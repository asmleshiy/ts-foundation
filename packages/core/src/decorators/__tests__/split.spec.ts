import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { Fn, Method } from '..'
import {
  BulkFailure,
  ConnectionFailure,
  Issue,
  NotFoundFailure,
  OperationCanceledIssue,
  RuntimeFailure,
  TypeFailure,
  UpstreamFailure,
  UpstreamUnavailableFailure,
  ValidationFailure,
} from '../../exceptions'

const BATCH = 8
const MAX_CALLS = 3

describe('Method.Split', () => {

  let send: Mock<(entries: number[]) => Promise<void>>
  let rejected: Mock<(entries: number[], issue: Issue) => unknown>
  let delivered: number[]
  let poison: Set<number>
  let batch: number[]

  const deadLetters = (entries: number[], issue: Issue): unknown => rejected(entries, issue)

  class Target {

    @Method.Split<number>({
      rejected: deadLetters,
      retry: { where: [UpstreamUnavailableFailure] },
      where: [UpstreamFailure],
    })
    async send (entries: number[]): Promise<void> {
      await send(entries)
    }

    @Method.Split<number>({ where: [UpstreamFailure] })
    async unhandled (entries: number[]): Promise<void> {
      await send(entries)
    }

    @Method.Split<number>({
      max_calls: MAX_CALLS,
      rejected: deadLetters,
      where: [UpstreamFailure],
    })
    async capped (entries: number[]): Promise<void> {
      await send(entries)
    }

    @Method.Split<number>({ rejected: deadLetters })
    async any (entries: number[]): Promise<void> {
      await send(entries)
    }

  }

  const refusing = async (entries: number[]): Promise<void> => {
    await Promise.resolve()

    if (entries.some(entry => poison.has(entry))) throw new UpstreamFailure({ args: { status: 400 } })

    delivered.push(...entries)
  }

  beforeEach(() => {
    batch = Array.from({ length: BATCH }, (_, index) => index)
    delivered = []
    poison = new Set()
    send = vi.fn(refusing)
    rejected = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('happy path', () => {

    describe('when the batch is taken', () => {

      it('should send it in one call', async () => {
        // When:
        await new Target().send(batch)

        // Then:
        expect(send).toHaveBeenCalledExactlyOnceWith(batch)
        expect(rejected).not.toHaveBeenCalled()
      })

    })

    describe('when one entry makes the whole batch fail', () => {

      it('should halve it until the entry is alone, deliver the others and reject it', async () => {
        // Given:
        const bad = faker.helpers.arrayElement(batch)

        poison.add(bad)

        // When:
        await new Target().send(batch)

        // Then: 1 + 2 + 2 + 2 calls for one entry in 8
        expect([...delivered].sort((a, b) => a - b)).toEqual(batch.filter(entry => entry !== bad))
        expect(send).toHaveBeenCalledTimes(7)
        expect(rejected).toHaveBeenCalledExactlyOnceWith([bad], expect.any(UpstreamFailure))
      })

      it('should send the parts in the batch\'s order', async () => {
        // Given:
        poison.add(5)

        // When:
        await new Target().send(batch)

        // Then:
        expect(delivered).toEqual([0, 1, 2, 3, 4, 6, 7])
      })

      it('should reject every bad entry on its own', async () => {
        // Given:
        poison.add(1).add(6)

        // When:
        await new Target().send(batch)

        // Then:
        expect(delivered).toEqual([0, 2, 3, 4, 5, 7])
        expect(rejected.mock.calls.map(([entries]) => entries)).toEqual([[1], [6]])
      })

    })

    describe('when the method throws a BulkFailure', () => {

      it('should reject the entries it lists, by their issues, and take the others as sent', async () => {
        // Given:
        const refused = new ValidationFailure()
        const missing = new NotFoundFailure()

        send.mockRejectedValueOnce(new BulkFailure({
          args: {
            failed: [
              { index: 1, issue: refused },
              { index: 3, issue: missing },
              { index: 5, issue: refused },
            ],
          },
        }))

        // When:
        await new Target().send(batch)

        // Then:
        expect(send).toHaveBeenCalledOnce()
        expect(rejected.mock.calls).toEqual([[[1, 5], refused], [[3], missing]])
      })

      it('should send the entries whose issues match retry again, together', async () => {
        // Given:
        const busy = new UpstreamUnavailableFailure()

        send.mockRejectedValueOnce(new BulkFailure({
          args: {
            failed: [
              { index: 2, issue: busy },
              { index: 4, issue: busy },
            ],
          },
        }))

        // When:
        await new Target().send(batch)

        // Then:
        expect(send).toHaveBeenNthCalledWith(2, [2, 4])
        expect(delivered).toEqual([2, 4])
        expect(rejected).not.toHaveBeenCalled()
      })

      it('should read its indexes in the part that was sent', async () => {
        // Given: the second half of a halved batch lists its first entry
        const refused = new ValidationFailure()

        send
          .mockRejectedValueOnce(new UpstreamFailure())
          .mockResolvedValueOnce()
          .mockRejectedValueOnce(BulkFailure.of({
            issueOf: (_, index) => index === 0 ? refused : undefined,
            results: [4, 5, 6, 7],
          }))

        // When:
        await new Target().send(batch)

        // Then:
        expect(rejected).toHaveBeenCalledExactlyOnceWith([4], refused)
      })

    })

    describe('when Fn.Split wraps a function', () => {

      it('should halve a failing batch as the decorator does', async () => {
        // Given:
        const sut = Fn.Split<number>({
          rejected: deadLetters,
          where: [UpstreamFailure],
        })(refusing)

        poison.add(0)

        // When:
        await sut(batch)

        // Then:
        expect(delivered).toEqual(batch.slice(1))
        expect(rejected).toHaveBeenCalledExactlyOnceWith([0], expect.any(UpstreamFailure))
      })

    })

    describe('when stacked under Bulk, above Retry', () => {

      it('should retry a transient error on each part and still isolate the bad entry', async () => {
        // Given: every first attempt of a call is refused as unavailable
        let attempt = 0

        class Stack {

          @Method.Bulk<number>({ amount: BATCH })
          @Method.Split<number>({
            rejected: deadLetters,
            where: [UpstreamFailure],
          })
          @Method.Retry({
            count: 1,
            delay_ms: 0,
            where: [UpstreamUnavailableFailure],
          })
          async send (entries: number[]): Promise<void> {
            attempt++

            if (attempt % 2 === 1) throw new UpstreamUnavailableFailure()

            await refusing(entries)
          }

        }

        poison.add(3)

        // When:
        await new Stack().send(batch)

        // Then:
        expect([...delivered].sort((a, b) => a - b)).toEqual([0, 1, 2, 4, 5, 6, 7])
        expect(rejected).toHaveBeenCalledExactlyOnceWith([3], expect.any(UpstreamFailure))
      })

    })

  })

  describe('edge cases', () => {

    describe('when rejected is left out', () => {

      it('should reject the call with a BulkFailure of the bad entries by their index in the batch', async () => {
        // Given:
        poison.add(6).add(2)

        // When:
        const result = new Target().unhandled(batch)

        // Then:
        await expect(result).rejects.toBeInstanceOf(BulkFailure)
        await result.catch((e: BulkFailure) => {
          expect(e.failed.map(({ index }) => index)).toEqual([2, 6])
          expect(e).toMatchObject({ method: 'unhandled', sender: 'Target' })
        })
        expect(delivered).toEqual([0, 1, 3, 4, 5, 7])
      })

      it('should list them in the batch\'s order whatever order the BulkFailure gave', async () => {
        // Given:
        send.mockRejectedValueOnce(new BulkFailure({
          args: {
            failed: [
              { index: 5, issue: new ValidationFailure() },
              { index: 1, issue: new NotFoundFailure() },
            ],
          },
        }))

        // When:
        const result = new Target().unhandled(batch)

        // Then:
        await expect(result).rejects.toSatisfy((e: BulkFailure) => e.failed.map(({ index }) => index).join() === '1,5')
      })

    })

    describe('when max_calls is reached', () => {

      it('should reject the entries not yet taken with the issue that left them unsent', async () => {
        // Given: the first call and both halves fail
        poison.add(0).add(7)

        // When:
        await new Target().capped(batch)

        // Then:
        expect(send).toHaveBeenCalledTimes(MAX_CALLS)
        expect(rejected.mock.calls.map(([entries]) => entries).flat().sort((a, b) => a - b)).toEqual(batch)
      })

    })

    describe('when several entries of a part are left with one issue', () => {

      it('should hand them to rejected together', async () => {
        // Given: every call fails
        const issue = new UpstreamFailure()

        send.mockRejectedValue(issue)

        // When:
        await new Target().capped(batch)

        // Then:
        expect(rejected.mock.calls).toEqual([
          [[0], issue],
          [[1], issue],
          [[2, 3], issue],
          [[4, 5, 6, 7], issue],
        ])
      })

    })

    describe('when the error is not an issue', () => {

      it('should hand rejected a RuntimeFailure of it', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        send.mockRejectedValue(error)

        // When:
        await new Target().any([1])

        // Then:
        expect(rejected).toHaveBeenCalledExactlyOnceWith([1], expect.any(RuntimeFailure))
        expect(rejected.mock.calls[0]?.[1]).toMatchObject({
          cause: error,
          message: error.message,
          method: 'any',
          sender: 'Target',
        })
      })

    })

    describe('when the batch is empty', () => {

      it('should call the method with it', async () => {
        // When:
        await new Target().send([])

        // Then:
        expect(send).toHaveBeenCalledExactlyOnceWith([])
      })

    })

    describe('when a BulkFailure lists an index outside the part', () => {

      it('should ignore it', async () => {
        // Given:
        send.mockRejectedValueOnce(new BulkFailure({ args: { failed: [{ index: BATCH, issue: new ValidationFailure() }] } }))

        // When:
        await new Target().send(batch)

        // Then:
        expect(rejected).not.toHaveBeenCalled()
      })

    })

  })

  describe('error paths', () => {

    describe('when the error does not match the filter', () => {

      it('should throw it as is, the parts sent before it staying sent', async () => {
        // Given: the second half fails with a connection error
        const error = new ConnectionFailure()

        poison.add(0)
        send.mockImplementation(async entries => entries.length < BATCH && entries.includes(BATCH - 1)
          ? Promise.reject(error)
          : refusing(entries))

        // When:
        const result = new Target().send(batch)

        // Then:
        await expect(result).rejects.toBe(error)
        expect(delivered).toEqual([1, 2, 3])
        expect(rejected).toHaveBeenCalledExactlyOnceWith([0], expect.any(UpstreamFailure))
      })

    })

    describe('when the call is canceled', () => {

      it('should throw the cancel without splitting', async () => {
        // Given:
        const issue = new OperationCanceledIssue()

        send.mockRejectedValue(issue)

        // When:
        const result = new Target().any(batch)

        // Then:
        await expect(result).rejects.toBe(issue)
        expect(send).toHaveBeenCalledOnce()
      })

    })

    describe('when rejected throws', () => {

      it('should send the rest, then throw its error', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        poison.add(0)
        rejected.mockRejectedValue(error)

        // When:
        const result = new Target().send(batch)

        // Then:
        await expect(result).rejects.toBe(error)
        expect(delivered).toEqual(batch.slice(1))
      })

    })

    describe('when the first argument is not an array', () => {

      it('should throw TypeFailure', async () => {
        await expect(new Target().send(1 as never)).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when the args are invalid', () => {

      it.each([
        ['max_calls: 0', { max_calls: 0 }],
        ['a fractional max_calls', { max_calls: 1.5 }],
        ['rejected that is not a function', { rejected: 'dead' }],
        ['retry that is not a filter', { retry: true }],
        ['two filters in retry', { retry: { where: [UpstreamFailure], where_not: [NotFoundFailure] } }],
        ['two filters', { where: [UpstreamFailure], where_not: [NotFoundFailure] }],
      ])('should throw TypeFailure for %s', (_, args) => {
        expect(() => Method.Split(args as never)).toThrow(TypeFailure)
      })

    })

  })

})
