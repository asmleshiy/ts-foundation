import 'reflect-metadata'

import { Project } from '@examples/project'

import { AppModule } from './app/app.module'

await Project.bootstrap({ module: AppModule })
