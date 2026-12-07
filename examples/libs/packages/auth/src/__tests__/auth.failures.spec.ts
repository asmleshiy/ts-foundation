import { faker } from '@faker-js/faker'
import {
  ForbiddenFailure,
  HttpStatus,
  isFailure,
  UnauthorizedFailure,
} from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import {
  ApiKeyFailure,
  AuthIssueCode,
  PermissionFailure,
  SessionFailure,
} from '..'

describe('auth failures', () => {

  it.each([
    {
      Class: ApiKeyFailure,
      Parent: UnauthorizedFailure,
      code: AuthIssueCode.ApiKey,
      http_status: HttpStatus.Unauthorized,
      message: 'API key rejected',
    },
    {
      Class: PermissionFailure,
      Parent: ForbiddenFailure,
      code: AuthIssueCode.Permission,
      http_status: HttpStatus.Forbidden,
      message: 'Permission denied',
    },
    {
      Class: SessionFailure,
      Parent: UnauthorizedFailure,
      code: AuthIssueCode.Session,
      http_status: HttpStatus.Unauthorized,
      message: 'Session rejected',
    },
  ])('should build $Class.name with its code, status and message', ({ Class, Parent, code, http_status, message }) => {
    const sut = new Class()

    expect(sut).toBeInstanceOf(Parent)
    expect(sut).toMatchObject({
      code,
      http_status,
      message,
      name: Class.name,
    })
    expect(isFailure(sut)).toBe(true)
  })

  it('should let args override the defaults', () => {
    // Given:
    const message = faker.lorem.sentence()

    // When:
    const sut = new PermissionFailure({ message })

    // Then:
    expect(sut).toMatchObject({
      code: AuthIssueCode.Permission,
      message,
    })
  })

  it('should keep its codes out of the library\'s scopes', () => {
    expect(Object.values(AuthIssueCode)).toEqual(['10.1', '10.2', '10.3'])
  })

})
