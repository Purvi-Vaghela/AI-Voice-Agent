import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisModule } from './redis/redis.module';
import { SttModule } from './stt/stt.module';
import { AiAgentModule } from './ai-agent/ai-agent.module';
import { TtsModule } from './tts/tts.module';
import { CallModule } from './call/call.module';

@Module({
  imports: [
    // Config — loads .env file globally
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Redis — global, provides RedisService to all modules
    RedisModule,

    // Feature modules
    SttModule,
    AiAgentModule,
    TtsModule,
    CallModule,
  ],
})
export class AppModule {}
