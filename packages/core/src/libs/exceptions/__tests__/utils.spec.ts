import { describe, expect, it } from 'vitest'

import { issueReasonDecode } from '..'

describe(issueReasonDecode.name, () => {

  it.each([
    ['1.0', [1, 0]],
    ['2.6.3', [2, 6, 3]],
    ['3.400.2', [3, 400, 2]],
    ['3.401.11', [3, 401, 11]],
  ])('should decode %s into its numeric parts', (value, expected) => {
    expect(issueReasonDecode(value)).toEqual(expected)
  })

})
