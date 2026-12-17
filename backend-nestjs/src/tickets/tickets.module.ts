import { Module } from '@nestjs/common';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { MessagesService } from './messages.service';
import { AiService } from './ai.service';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, MessagesService, AiService],
  exports: [TicketsService],
})
export class TicketsModule {}