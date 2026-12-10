import { Module } from '@nestjs/common';

import { AiModule } from '../ai';
import { RagModule } from '../google-drive/rag';
import { ProjectsModule } from '../projects';
import { TasksModule } from '../tasks';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

/** GET /search, behind the command palette. */
@Module({
  imports: [TasksModule, ProjectsModule, AiModule, RagModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
