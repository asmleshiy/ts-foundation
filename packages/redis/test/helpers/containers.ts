import { Cluster, Redis } from 'ioredis'
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers'

import { RedisClient } from '../../src/lib/types'

const IMAGE = 'redis:7.4-alpine'
const CLUSTER_PORTS = [7000, 7001, 7002]
const STANDALONE_PORT = 6379

export type StartedRedis = {
  client: RedisClient
  stop: () => Promise<void>
  subscriber: RedisClient
}

export type RedisTarget = [name: string, start: () => Promise<StartedRedis>]

const stopping = (container: StartedTestContainer, ...clients: RedisClient[]) => async (): Promise<void> => {
  clients.forEach(client => client.disconnect())
  await container.stop()
}

/**
 * @description A standalone Redis in Docker and a client connected to it.
 */
export const startRedis = async (): Promise<StartedRedis> => {
  const container = await new GenericContainer(IMAGE)
    .withExposedPorts(STANDALONE_PORT)
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .start()
  const client = new Redis({
    host: container.getHost(),
    port: container.getMappedPort(STANDALONE_PORT),
  })
  const subscriber = client.duplicate()

  return {
    client,
    stop: stopping(container, client, subscriber),
    subscriber,
  }
}

const isClusterUp = async (client: Cluster): Promise<boolean> => {
  const info = await client.cluster('INFO').catch(() => '')

  return String(info).includes('cluster_state:ok')
}

/**
 * @description A Redis Cluster of three primaries in one container, and a cluster client reaching it through
 * the mapped ports: the nodes announce `127.0.0.1:<port>`, which `natMap` translates.
 */
export const startCluster = async (): Promise<StartedRedis> => {
  const nodes = CLUSTER_PORTS
    .map(port => `redis-server --port ${ port } --cluster-enabled yes --cluster-config-file nodes-${ port }.conf --save '' --appendonly no --daemonize yes`)
    .join(' && ')
  const addresses = CLUSTER_PORTS.map(port => `127.0.0.1:${ port }`).join(' ')
  const container = await new GenericContainer(IMAGE)
    .withExposedPorts(...CLUSTER_PORTS)
    .withCommand(['sh', '-c', `${ nodes } && sleep 1 && redis-cli --cluster create ${ addresses } --cluster-replicas 0 --cluster-yes && tail -f /dev/null`])
    .withWaitStrategy(Wait.forLogMessage('All 16384 slots covered'))
    .start()
  const host = container.getHost()
  const natMap = Object.fromEntries(CLUSTER_PORTS.map(port => [`127.0.0.1:${ port }`, {
    host,
    port: container.getMappedPort(port),
  }]))
  const client = new Cluster(CLUSTER_PORTS.map(port => ({
    host,
    port: container.getMappedPort(port),
  })), { natMap })

  while (!await isClusterUp(client)) {
    await new Promise(resolve => { setTimeout(resolve, 100) })
  }

  const subscriber = client.duplicate()

  return {
    client,
    stop: stopping(container, client, subscriber),
    subscriber,
  }
}

/**
 * @description Drops the script cache of every node, as a restart or a failover would.
 */
export const flushScripts = async (client: RedisClient): Promise<void> => {
  const nodes = client instanceof Cluster ? client.nodes('master') : [client]

  await Promise.all(nodes.map(node => node.script('FLUSH')))
}

export const REDIS_TARGETS: RedisTarget[] = [
  ['a standalone Redis', startRedis],
  ['a Redis Cluster', startCluster],
]

export const CONTAINER_TIMEOUT_MS = 120_000
