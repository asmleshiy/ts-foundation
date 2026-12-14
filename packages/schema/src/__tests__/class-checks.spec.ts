import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { Field, Schema } from '..'

import { holderOf } from './holder'

const AFTER = 'date_to must be after date_from'

class Period {

  @Field.Date()
  date_from: Date

  @Field.Date({ verify: (date_to, { date_from }) => date_to > date_from || AFTER })
  date_to: Date

}

@Schema.Check({ check: ({ email, phone }) => Boolean(email ?? phone) || 'An email or a phone is required' })
class Contact {

  @Field.Email({ optional: true })
  email?: string

  @Field.String({ optional: true })
  phone?: string

}

describe('checks after every field', () => {

  describe('verify', () => {

    it('should take a valid range, the instance parsed and typed', () => {
      // When:
      const result = Schema.parse({ of: Period, value: { date_from: '2026-01-01', date_to: '2026-02-01' } })

      // Then:
      expect(result).toBeInstanceOf(Period)
      expect(result.date_to).toEqual(new Date('2026-02-01T00:00:00Z'))
    })

    it('should fail a reversed range at the field\'s own path, code custom', () => {
      // When:
      const result = Schema.safeParse({ of: Period, value: { date_from: '2026-02-01', date_to: '2026-01-01' } })

      // Then:
      expect(result).toEqual({ issues: [{ code: 'custom', message: AFTER, path: 'date_to' }], success: false })
    })

    it('should not run when a field failed, reporting that field alone', () => {
      // Given:
      let calls = 0

      class Counted {

        @Field.Int()
        min: number

        @Field.Int({
          verify: () => {
            calls += 1

            return true
          },
        })
        max: number

      }

      // When:
      const result = Schema.safeParse({ of: Counted, value: { max: 1, min: 'x' } })

      // Then:
      expect(result).toEqual({ issues: [expect.objectContaining({ code: 'invalid_type', path: 'min' })], success: false })
      expect(calls).toBe(0)
    })

    it('should not run for a field left out, nor for null', () => {
      // Given:
      class Window {

        @Field.Date()
        from: Date

        @Field.Date({ nullable: true, optional: true, verify: () => false })
        to?: Date | null

      }

      // When:
      const results = [{ from: '2026-01-01' }, { from: '2026-01-01', to: null }].map(value => Schema.safeParse({ of: Window, value }))

      // Then:
      expect(results).toEqual([expect.objectContaining({ success: true }), expect.objectContaining({ success: true })])
    })

    it.each([
      ['a nested class\'s rule under the holder\'s path, the holder\'s own not run', { date_from: '2026-02-01', date_to: '2026-01-01' }, 3, [
        { code: 'custom', message: AFTER, path: 'stay.date_to' },
      ]],
      ['under its alias, with message applied', { date_from: '2026-01-01', date_to: '2026-02-01' }, 3, [
        { code: 'custom', message: 'Too many guests for the room', path: 'guestCount' },
      ]],
    ])('should report %s', (_, stay, guestCount, issues) => {
      // Given:
      class Booking {

        @Field.Object({ of: Period })
        stay: Period

        @Field.Int({ alias: 'guestCount', message: 'Too many guests for the room', verify: guests => guests <= 2 })
        guests: number

      }

      // When:
      const result = Schema.safeParse({ of: Booking, value: { guestCount, stay } })

      // Then:
      expect(result).toEqual({ issues, success: false })
    })

    it('should report a rule that throws by its error\'s message, and Invalid value for false', () => {
      // Given:
      class Rules {

        @Field.Int({
          verify: () => {
            throw new Error('Boom')
          },
        })
        a: number

        @Field.Int({ verify: () => false })
        b: number

      }

      // When:
      const result = Schema.safeParse({ of: Rules, value: { a: 1, b: 2 } })

      // Then:
      expect(result).toEqual({
        issues: [
          { code: 'custom', message: 'Boom', path: 'a' },
          { code: 'custom', message: 'Invalid value', path: 'b' },
        ],
        success: false,
      })
    })

    it('should travel with its field into Pick and Partial', () => {
      // Given:
      const Picked = Schema.Pick({ keys: ['date_from', 'date_to'], of: Period })
      const Patch = Schema.Partial({ of: Period })
      const reversed = { date_from: '2026-02-01', date_to: '2026-01-01' }

      // When:
      const results = [Picked, Patch].map(of => Schema.safeParse({ of, value: reversed }))

      // Then:
      expect(results).toEqual([
        expect.objectContaining({ issues: [expect.objectContaining({ message: AFTER })] }),
        expect.objectContaining({ issues: [expect.objectContaining({ message: AFTER })] }),
      ])
    })

    it('should report through Schema.standard with its code', () => {
      // When:
      const result = Schema.standard({ of: Period })['~standard'].validate({ date_from: '2026-02-01', date_to: '2026-01-01' })

      // Then:
      expect(result).toEqual({ issues: [{ code: 'custom', message: AFTER, path: ['date_to'] }] })
    })

  })

  describe('Schema.Check', () => {

    it('should take an instance passing it', () => {
      // When:
      const result = Schema.safeParse({ of: Contact, value: { phone: '+100' } })

      // Then:
      expect(result).toEqual({ success: true, value: expect.any(Contact) })
    })

    it('should report at the class itself, the root being the empty path', () => {
      // When:
      const result = Schema.safeParse({ of: Contact, value: {} })

      // Then:
      expect(result).toEqual({
        issues: [{ code: 'custom', message: 'An email or a phone is required', path: '' }],
        success: false,
      })
    })

    it('should report at path, under the path of the field holding the class', () => {
      // Given:
      @Schema.Check({ check: ({ password, repeat }) => password === repeat || 'The passwords differ', path: 'repeat' })
      class Passwords {

        @Field.String()
        password: string

        @Field.String()
        repeat: string

      }

      const Holder = holderOf(Field.Object({ of: Passwords }))

      // When:
      const result = Schema.safeParse({ of: Holder, value: { value: { password: 'a', repeat: 'b' } } })

      // Then:
      expect(result).toEqual({
        issues: [{ code: 'custom', message: 'The passwords differ', path: 'value.repeat' }],
        success: false,
      })
    })

    it('should run the fields\' verify, then the class\'s rules in the order written, the parent\'s first', () => {
      // Given:
      const order: string[] = []

      const rule = (name: string) => (): boolean => {
        order.push(name)

        return true
      }

      @Schema.Check({ check: rule('parent') })
      class Parent {

        @Field.Int({ verify: rule('parent field') })
        a: number

      }

      @Schema.Check({ check: rule('first') })
      @Schema.Check({ check: rule('second') })
      class Child extends Parent {

        @Field.Int({ verify: rule('child field') })
        b: number

      }

      // When:
      Schema.parse({ of: Child, value: { a: 1, b: 2 } })

      // Then:
      expect(order).toEqual(['parent field', 'child field', 'parent', 'first', 'second'])
    })

    it('should not be copied into a mapped class', () => {
      // When:
      const result = Schema.safeParse({ of: Schema.Partial({ of: Contact }), value: {} })

      // Then:
      expect(result).toEqual(expect.objectContaining({ success: true }))
    })

    it('should not run when a field failed', () => {
      // When:
      const result = Schema.safeParse({ of: Contact, value: { email: 'nope' } })

      // Then:
      expect(result).toEqual({ issues: [expect.objectContaining({ path: 'email' })], success: false })
    })

  })

  describe('error paths', () => {

    it('should throw TypeFailure for a verify that is no function', () => {
      // When:
      const sut = () => Field.Int({ verify: true as never })

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow('Field.Int takes a function as verify')
    })

    it.each([
      ['Field.Array', () => Field.Array({ of: Field.Int({ verify: () => true }) })],
      ['Schema.standard', () => Schema.standard({ of: Field.Int({ verify: () => true }) })],
    ])('should throw TypeFailure for a field with verify given to %s', (decorator, sut) => {
      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow(`${ decorator } takes no field with verify as of; verify runs on a field of a class`)
    })

    it.each<[string, unknown, string]>([
      ['no check', {}, 'Schema.Check takes a function as check'],
      ['an empty path', { check: () => true, path: '' }, 'Schema.Check takes an input key as path'],
    ])('should throw TypeFailure for Schema.Check with %s', (_, args, message) => {
      // When:
      const sut = () => Reflect.apply(Schema.Check, undefined, [args])

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow(message)
    })

    it('should throw TypeFailure for Schema.Check on anything but a class', () => {
      // Given:
      const decorator = Schema.Check({ check: () => true }) as (...args: unknown[]) => void

      // When:
      const sut = () => decorator({}, 'name')

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(sut).toThrow('Schema.Check takes a class')
    })

  })

})
