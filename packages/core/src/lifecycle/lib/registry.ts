export type Disposer = () => Promise<unknown> | unknown

/**
 * @description `scope` is the scope of the decorator holding the state, the global one when left out.
 */
export type Registration = {
  dispose: Disposer
  owner: object
  scope?: object
}

export const DISPOSERS: unique symbol = Symbol.for('@ts-foundation/core/disposers')

type Holder = {
  [DISPOSERS]?: Set<Registration>
}

/**
 * @description The disposers of every copy of the package, kept on `globalThis`.
 */
export const registrations = (): Set<Registration> => {
  const holder = globalThis as Holder

  holder[DISPOSERS] ??= new Set()

  return holder[DISPOSERS]
}

/**
 * @description Registers `dispose` for state held on behalf of `owner`; returns the function that removes it.
 */
/**
 * @description Hands the disposers of `from` to `to`, for a class decorator that returns a new class.
 */
export const moveDisposers = (from: object, to: object): void => {
  registrations().forEach(registration => {
    if (registration.owner === from) registration.owner = to
  })
}

export const registerDisposer = (owner: object, dispose: Disposer, scope?: object): () => void => {
  const registration: Registration = {
    dispose,
    owner,
    ...scope === undefined ? {} : { scope },
  }

  registrations().add(registration)

  return () => { registrations().delete(registration) }
}
