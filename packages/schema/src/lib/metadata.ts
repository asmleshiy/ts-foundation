/**
 * @description `Symbol`, as far as its `metadata` is concerned.
 */
export type MetadataHolder = {
  metadata?: symbol
}

/**
 * @description Gives the runtime the `Symbol.metadata` standard field decorators store their fields under, where it
 * has none yet (Node 24 has none); the registered symbol, as TypeScript and other libraries install it.
 */
export const installMetadata = (): void => {
  const holder = Symbol as MetadataHolder

  holder.metadata ??= Symbol.for('Symbol.metadata')
}
