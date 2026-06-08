import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import * as path from 'path';
import * as express from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // ── CORS ───────────────────────────────────────────────────────────────
  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile, curl, Postman)
      if (!origin) return callback(null, true);
      // Allow any localhost port (5173, 5174, 3000, etc.)
      if (origin.match(/^http:\/\/localhost:\d+$/)) return callback(null, true);
      // Allow configured FRONTEND_URL
      if (process.env.FRONTEND_URL && origin === process.env.FRONTEND_URL) return callback(null, true);
      callback(new Error('CORS: origin not allowed — ' + origin));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  });

  // ── Global Validation ──────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // ── WebSocket Adapter ──────────────────────────────────────────────────
  app.useWebSocketAdapter(new IoAdapter(app));

  // ── Static Files ───────────────────────────────────────────────────────
  // Serve uploaded audio files
  const uploadsDir = path.join(process.cwd(), 'uploads');
  app.use('/uploads', express.static(uploadsDir));

  // Serve mock audio files
  const mockAudioDir = path.join(process.cwd(), 'mock-audio');
  app.use('/mock-audio', express.static(mockAudioDir));

  // ── Start Server ───────────────────────────────────────────────────────
  const port = process.env.PORT || 3001;
  await app.listen(port);

  console.log(`
  ╔═══════════════════════════════════════════════════╗
  ║         🎙️  AI Voice Agent Backend Running         ║
  ╠═══════════════════════════════════════════════════╣
  ║  HTTP  → http://localhost:${port}                   ║
  ║  WS    → ws://localhost:${port}/call/live            ║
  ╠═══════════════════════════════════════════════════╣
  ║  Endpoints:                                       ║
  ║  POST /call/start         → Start call session    ║
  ║  POST /call/audio?callId  → Upload & process      ║
  ║  GET  /call/:id           → Get call state        ║
  ║  POST /call/respond       → Manual AI response    ║
  ║  GET  /call/leads         → Lead dashboard data   ║
  ║  GET  /health             → Health check          ║
  ╚═══════════════════════════════════════════════════╝
  `);
}

bootstrap();
