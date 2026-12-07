import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import { BootstrapSettings } from '..'
import { bootstrapProjectOf } from '../utils/bootstrap-project'

const settingsOf = (env: AppEnv, version?: string): BootstrapSettings => ({
  env,
  port: 3000,
  project: 'some-project',
  version,
})

describe(bootstrapProjectOf.name, () => {

  describe('when given the settings', () => {

    it.each(Object.values(AppEnv))('should name the namespace <project>-<env> for %s', env => {
      // Then:
      expect(bootstrapProjectOf(settingsOf(env)).namespace).toBe(`some-project-${ env }`)
    })

    it.each<[AppEnv, boolean]>([
      [AppEnv.Local, false],
      [AppEnv.Dev, false],
      [AppEnv.Prod, true],
    ])('should tell whether %s is production', (env, expected) => {
      // Then:
      expect(bootstrapProjectOf(settingsOf(env)).is_production).toBe(expected)
    })

    it('should keep the project, environment, port and version', () => {
      // Given:
      const version = faker.system.semver()

      // When:
      const project = bootstrapProjectOf(settingsOf(AppEnv.Dev, version))

      // Then:
      expect(project).toEqual(expect.objectContaining({
        env: AppEnv.Dev,
        port: 3000,
        project: 'some-project',
        version,
      }))
    })

    it('should be frozen', () => {
      // Then:
      expect(Object.isFrozen(bootstrapProjectOf(settingsOf(AppEnv.Local)))).toBe(true)
    })

  })

})
