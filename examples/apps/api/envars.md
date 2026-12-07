| Variable                    | Type                           | Required | Default                 | Description                                                                                 | Read by                            |
|-----------------------------|--------------------------------|----------|-------------------------|---------------------------------------------------------------------------------------------|------------------------------------|
| AUTH_CLIENT_URL             | string (uri)                   | yes      |                         | The auth app, which verifies the API keys this app is called with                           | AuthClientEnvConfig.url            |
| DATABASE_CONFIG_JSON        | json, secret                   | yes      |                         | The app's PostgreSQL database and the size of its pool, as JSON                             | DatabaseEnvConfig.config           |
| DEBUG_LOG_LEVEL             | debug \| info \| warn \| error | no       | `info`                  | The lowest level written, info when left out                                                | DebugEnvConfig.level               |
| OTEL_EXPORTER_OTLP_ENDPOINT | string (uri)                   | no       | `http://localhost:4318` | The OTLP endpoint traces, metrics and logs are sent to, http://localhost:4318 when left out | ProjectTelemetryEnvConfig.endpoint |
| OTEL_SDK_DISABLED           | boolean                        | no       | `false`                 | true turns the telemetry off                                                                | ProjectTelemetryEnvConfig.disabled |
| PROJECT_ENV                 | local \| dev \| prod           | yes      |                         | The environment the process runs in                                                         | ProjectEnvConfig.env               |
| PROJECT_NAME                | string                         | yes      |                         | The project the process belongs to                                                          | ProjectEnvConfig.project           |
| PROJECT_PORT                | integer                        | no       | `3000`                  | The HTTP port, 3000 when left out; 0 lets the system pick a free one                        | ProjectEnvConfig.port              |
| PROJECT_VERSION             | string                         | no       | `v0.0.0`                | The build version, set by the image build; v0.0.0 when left out                             | ProjectEnvConfig.version           |
| REDIS_CONFIG_JSON           | json, secret                   | yes      |                         | The Redis server and the prefix of its keys, as JSON                                        | RedisEnvConfig.config              |

## Example

```dotenv
AUTH_CLIENT_URL=http://localhost:3001
DATABASE_CONFIG_JSON='{"pool_max":10,"url":"postgres://user:password@localhost:5432/app"}'
# DEBUG_LOG_LEVEL=info
# OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
# OTEL_SDK_DISABLED=false
PROJECT_ENV=local
PROJECT_NAME=some-project
# PROJECT_PORT=3000
# PROJECT_VERSION=v1.0.0
REDIS_CONFIG_JSON='{"prefix":"some-project-local:","url":"redis://localhost:6379"}'
```
