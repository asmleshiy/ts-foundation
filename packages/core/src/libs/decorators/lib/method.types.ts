namespace NS {

  export interface MethodDecorator<T> {
    (
      target: object,
      propertyKey: string,
      descriptor: PropertyDescriptor,
    ): TypedPropertyDescriptor<(...args: any[]) => T>
  }

  export type SingleArgs = {
    error: boolean
  }

  export type RetryArgs = {
    count: number
    delay_ms: number
  }

  export type ThrottleArgs = {
    limit: number
    timeout_ms?: number
  }

}

export default NS
