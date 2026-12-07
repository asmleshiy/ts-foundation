type AnyMethod = (this: object, ...args: any[]) => unknown

/**
 * @description The context a standard decorator gets for a method named `name`.
 */
export const contextOf = <F extends AnyMethod> (name: string, method: F): ClassMethodDecoratorContext<object, F> => ({
  kind: 'method',
  name,
  static: false,
  private: false,
  access: {
    has: () => true,
    get: () => method,
  },
  addInitializer: () => undefined,
  metadata: {},
})
