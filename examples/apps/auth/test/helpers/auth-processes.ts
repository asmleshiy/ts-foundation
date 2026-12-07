import type { ChildProcess } from 'node:child_process'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import request from 'supertest'
import { build } from 'tsdown'

const AUTH_DIR = fileURLToPath(new URL('../../', import.meta.url))

const READY_TIMEOUT_MS = 30_000 as const
const STOP_TIMEOUT_MS = 10_000 as const

type AuthProcessesArgs = {
  database_url: string

  /**
   * Variables set over the ones every process gets.
   */
  env?: Record<string, string>

  /**
   * Starts the processes as `start` does, with `--import ./dist/instrumentation.js`.
   */
  instrumented?: boolean
  project: string
}

type AuthProcess = {
  child: ChildProcess
  stderr: string[]
  url: string
}

const serverUrl = (): string => (JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url

const freePort = (): Promise<number> => new Promise((resolve, reject) => {
  const server = createServer()

  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address() as AddressInfo

    server.close(() => resolve(port))
  })
})

/**
 * Builds `auth` into its `dist`, as `pnpm build` does, so the processes never run a stale bundle.
 */
export const buildAuth = async (): Promise<void> => {
  await build({
    config: join(AUTH_DIR, 'tsdown.config.ts'),
    cwd: AUTH_DIR,
    logLevel: 'error',
  })
}

/**
 * Creates a database named `name` on the specs' server with `auth`'s migrations applied, and returns its URL.
 */
export const createAuthDatabase = async (name: string): Promise<string> => {
  const admin = new Client({ connectionString: serverUrl() })

  await admin.connect()
  await admin.query(`create database "${ name }"`)
  await admin.end()

  const url = new URL(serverUrl())

  url.pathname = `/${ name }`

  const client = new Client({ connectionString: url.toString() })

  await client.connect()
  await migrate(drizzle({ client }), { migrationsFolder: join(AUTH_DIR, 'migrations') })
  await client.end()

  return url.toString()
}

/**
 * `auth`'s bundle run as child processes over one database and one Redis namespace, each on a port of its own. They
 * run in an empty directory, so no `.env` reaches them, and get every variable they read explicitly.
 */
export class AuthProcesses {

  readonly #args: AuthProcessesArgs
  readonly #processes: AuthProcess[] = []

  #cwd: string | undefined

  constructor (args: AuthProcessesArgs) {
    this.#args = args
  }

  /**
   * Starts `count` processes and returns their base URLs once each answers `GET /health`.
   */
  async start (count: number): Promise<string[] | never> {
    this.#cwd ??= await mkdtemp(join(tmpdir(), 'auth-processes-'))

    const started = await Promise.all(Array.from({ length: count }, () => this.#spawn()))

    this.#processes.push(...started)
    await Promise.all(started.map(one => this.#ready(one)))

    return started.map(({ url }) => url)
  }

  /**
   * Kills the process at `url` with `SIGKILL`, as a crash or an out-of-memory kill would: no shutdown runs.
   */
  async kill (url: string): Promise<void | never> {
    const found = this.#processes.find(one => one.url === url)

    if (!found) throw new Error(`No auth process runs at ${ url }`)

    const exited = once(found.child, 'exit')

    found.child.kill('SIGKILL')
    await exited
  }

  /**
   * Sends `SIGTERM` to every process and waits for it to exit, `SIGKILL` after 10 seconds.
   */
  async stop (): Promise<void> {
    await Promise.all(this.#processes.map(async ({ child }) => {
      if (child.exitCode !== null || child.signalCode !== null) return

      const exited = once(child, 'exit')

      child.kill('SIGTERM')

      const timer = setTimeout(() => child.kill('SIGKILL'), STOP_TIMEOUT_MS)

      await exited
      clearTimeout(timer)
    }))

    this.#processes.length = 0

    if (this.#cwd) {
      await rm(this.#cwd, {
        force: true,
        recursive: true,
      })
    }

    this.#cwd = undefined
  }

  async #spawn (): Promise<AuthProcess> {
    const {
      database_url,
      env,
      instrumented,
      project,
    } = this.#args
    const port = await freePort()
    const imports = instrumented ? ['--import', join(AUTH_DIR, 'dist/instrumentation.js')] : []
    const child = spawn(process.execPath, [...imports, join(AUTH_DIR, 'dist/main.js')], {
      cwd: this.#cwd,
      env: {
        DATABASE_CONFIG_JSON: JSON.stringify({ url: database_url }),
        DEBUG_LOG_LEVEL: 'error',
        OTEL_SDK_DISABLED: 'true',
        PATH: process.env.PATH,
        PROJECT_ENV: 'dev',
        PROJECT_NAME: project,
        PROJECT_PORT: String(port),
        REDIS_CONFIG_JSON: process.env.REDIS_CONFIG_JSON,
        ...env,
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    const stderr: string[] = []

    child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString()))

    return {
      child,
      stderr,
      url: `http://127.0.0.1:${ port }`,
    }
  }

  async #ready ({ child, stderr, url }: AuthProcess): Promise<void | never> {
    const deadline = Date.now() + READY_TIMEOUT_MS

    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`auth exited with ${ child.exitCode }:\n${ stderr.join('') }`)

      const status = await request(url)
        .get('/health')
        .then(({ status }) => status, () => 0)

      if (status === 200) return

      await sleep(200)
    }

    throw new Error(`auth did not answer at ${ url } within ${ READY_TIMEOUT_MS } ms:\n${ stderr.join('') }`)
  }

}
