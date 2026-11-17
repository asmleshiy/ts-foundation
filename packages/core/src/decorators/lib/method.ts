import { BulkEmitter } from './bulk-emitter'
import { Delay } from './delay'
import { HashTable } from './hash-table'
import { Instance } from './instance'
import { Once } from './once'
import { Retry } from './retry'
import { Single } from './single'
import { Throttle } from './throttle'
import { TryCatch } from './try-catch'

type MethodDecorators = {
  BulkEmitter: typeof BulkEmitter
  Delay: typeof Delay
  HashTable: typeof HashTable
  Instance: typeof Instance
  Once: typeof Once
  Retry: typeof Retry
  Single: typeof Single
  Throttle: typeof Throttle
  TryCatch: typeof TryCatch
}

/**
 * @description Method decorators. Each one works with `experimentalDecorators` and with standard
 * decorators.
 */
export const Method: Readonly<MethodDecorators> = Object.freeze({
  BulkEmitter,
  Delay,
  HashTable,
  Instance,
  Once,
  Retry,
  Single,
  Throttle,
  TryCatch,
})
