import { GenericContainer, Wait } from 'testcontainers'

const IMAGE = 'redis:7.4-alpine'
const PORT = 6379

/**
 * Starts one Redis for the whole run and hands it to every spec as `REDIS_CONFIG_JSON`, which the workers inherit:
 * each app the specs boot reaches it under its own namespace.
 */
const setup = async (): Promise<() => Promise<void>> => {
  const container = await new GenericContainer(IMAGE)
    .withExposedPorts(PORT)
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .start()

  process.env.REDIS_CONFIG_JSON = JSON.stringify({ url: `redis://${ container.getHost() }:${ container.getMappedPort(PORT) }` })

  return async () => {
    await container.stop()
  }
}

export default setup
