import { BOOTSTRAP_RUNNING } from '../const/bootstrap.const'

type RunningHolder = {
  [BOOTSTRAP_RUNNING]?: boolean
}

/**
 * @description Whether the app of this process runs: set once it listens, before the `OnRunning` hooks, cleared
 * when it shuts down. Held on `globalThis`, since a decorator cannot reach the app's injector: one app per process.
 */
export const isBootstrapRunning = (): boolean => (globalThis as RunningHolder)[BOOTSTRAP_RUNNING] === true

export const setBootstrapRunning = (running: boolean): void => {
  (globalThis as RunningHolder)[BOOTSTRAP_RUNNING] = running
}
