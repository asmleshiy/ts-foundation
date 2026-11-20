/**
 * @description Gives the runtime the `Symbol.metadata` standard field decorators store their fields under, where it
 * has none yet (Node 24 has none); the registered symbol, as TypeScript and other libraries install it.
 */
export const installMetadata = (): void => {
  const holder = Symbol as { metadata?: symbol }

  holder.metadata ??= Symbol.for('Symbol.metadata')
}
