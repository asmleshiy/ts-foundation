import { TypeFailure } from '../../exceptions'

type AnyFunction = (...args: any[]) => unknown

/**
 * @description A function wrapper: takes a function and returns one of its type, as every `Fn` wrapper does.
 */
export type Wrapper<F> = (fn: F) => F

type Wrap = (fn: unknown) => unknown

/**
 * @description Applies a stack of wrappers to `fn` in one call, the first wrapper outermost, as stacked `@Method`
 * decorators read: `Fn.compose(a, b, fn)` is `a(b(fn))`. The result has `fn`'s type, and a wrapper that does not
 * accept `fn` fails to compile. No wrapper, a wrapper that is not a function, or a last argument that is not a
 * function throws `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * const fetchUser = Fn.compose(
 *   Fn.TryCatch({ logging: true }),
 *   Fn.Retry({ count: 3 }),
 *   Fn.Timeout({ timeout_ms: 2_000 }),
 *   async (id: string): Promise<User> => { … },
 * )
 * ```
 */
export function compose<F extends AnyFunction> (...args: [Wrapper<F>, ...Wrapper<F>[], F]): F {
  const fn: unknown = args.at(-1)
  const wrappers: unknown[] = args.slice(0, -1)

  if (typeof fn !== 'function' || !wrappers.length || wrappers.some(wrapper => typeof wrapper !== 'function')) {
    throw new TypeFailure({ message: 'Fn.compose takes one or more wrappers, then the function' })
  }

  return (wrappers as Wrap[]).reduceRight<unknown>((wrapped, wrap) => wrap(wrapped), fn) as F
}
