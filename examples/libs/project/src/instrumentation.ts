/**
 * @description Loaded with `node --import` before the app: registers the ESM loader hook of
 * `@opentelemetry/instrumentation` and enables the driver instrumentations, so the drivers the app imports are
 * patched. Records nothing until `Project` starts the SDK.
 */
import { register } from 'node:module'

import { projectInstrumentations } from './utils/project-instrumentations'

register('@opentelemetry/instrumentation/hook.mjs', import.meta.url)

projectInstrumentations()
