import 'reflect-metadata'

import { Project } from '@examples/project'

import { CommandsModule } from './commands/commands.module'

await Project.cli({ module: CommandsModule })
