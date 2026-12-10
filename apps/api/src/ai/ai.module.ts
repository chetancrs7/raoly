import { Module } from '@nestjs/common';

import { RagModule } from '../google-drive/rag';
import { ProjectsModule } from '../projects';
import { TasksModule } from '../tasks';
import { AiController } from './ai.controller';
import { AiProviderService } from './ai-provider.service';
import { AiToolsService } from './ai-tools.service';
import { ChatController } from './chat.controller';
import { ChatRepository } from './chat.repository';
import { ChatService } from './chat.service';
import { ChatPromptService } from './chat-prompt.service';
import { NlTaskService } from './nl-task.service';
import { RetroSummaryService } from './retro-summary.service';

/**
 * The AI features, on Gemini through the AI SDK: chat over attached files with
 * read-only task lookups, plain-English task proposals, and the digest's
 * weekly reflection. Off without GEMINI_API_KEY or with ENABLE_AI=false.
 * Nothing here writes tasks or projects.
 */
@Module({
  imports: [TasksModule, ProjectsModule, RagModule],
  controllers: [AiController, ChatController],
  providers: [
    AiProviderService,
    AiToolsService,
    ChatPromptService,
    ChatRepository,
    ChatService,
    NlTaskService,
    RetroSummaryService,
  ],
  // Meeting briefs use the model; the weekly digest adds the reflection.
  // ChatRepository: the command palette searches chat titles.
  exports: [AiProviderService, ChatRepository, RetroSummaryService],
})
export class AiModule {}
