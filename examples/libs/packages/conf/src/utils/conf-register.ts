import { registerAs } from '@nestjs/config'
import { Config } from '@ts-foundation/config'

import { ConfFactory, ConfRegisterFromClassArgs } from '../types/conf.types'

type TransformedArgs<T extends object, R extends object> = Required<ConfRegisterFromClassArgs<T, R>>

/**
 * @description Also registers the class with `Config`, so `Config.check()` and `Config.markdown()` cover it.
 */
function fromClass<T extends object, R extends object> (args: TransformedArgs<T, R>): ConfFactory<R>
function fromClass<T extends object> (args: Omit<ConfRegisterFromClassArgs<T>, 'transform'>): ConfFactory<T>
function fromClass ({ of, token, transform }: ConfRegisterFromClassArgs<object>): ConfFactory<object> {
  const handle = Config.register({ of })

  return registerAs(token, () => {
    const config = handle.get()

    return transform ? transform(config) : config
  })
}

export const ConfRegister = Object.freeze({ fromClass })
