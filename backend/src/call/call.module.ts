import { Module } from '@nestjs/common';
import { CallController } from './call.controller';
import { CallService } from './call.service';
import { CallGateway } from './call.gateway';
import { SttModule } from '../stt/stt.module';
import { AiAgentModule } from '../ai-agent/ai-agent.module';
import { TtsModule } from '../tts/tts.module';

@Module({
  imports: [SttModule, AiAgentModule, TtsModule],
  controllers: [CallController],
  providers: [CallService, CallGateway],
})
export class CallModule {}
