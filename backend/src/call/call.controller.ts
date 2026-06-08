import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UploadedFile,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import { CallService } from './call.service';
import { StartCallDto } from './dto/start-call.dto';
import { RespondDto } from './dto/respond.dto';

@Controller()
export class CallController {
  constructor(private readonly callService: CallService) {}

  // ─── Health ──────────────────────────────────────────────────────────────

  @Get('health')
  async getHealth() {
    return this.callService.getHealth();
  }

  // ─── POST /call/start ────────────────────────────────────────────────────

  @Post('call/start')
  @HttpCode(HttpStatus.CREATED)
  async startCall(@Body() dto: StartCallDto) {
    return this.callService.startCall(dto);
  }

  // ─── POST /call/audio ─────────────────────────────────────────────────────

  @Post('call/audio')
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          // Preserve original filename for mock map lookup
          cb(null, file.originalname);
        },
      }),
      fileFilter: (req, file, cb) => {
        const allowedTypes = ['.mp3', '.wav', '.ogg', '.m4a', '.webm'];
        const ext = path.extname(file.originalname).toLowerCase();
        if (allowedTypes.includes(ext)) {
          cb(null, true);
        } else {
          cb(new Error(`Unsupported file type: ${ext}`), false);
        }
      },
      limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
    }),
  )
  async processAudio(
    @UploadedFile() file: Express.Multer.File,
    @Query('callId') callId: string,
  ) {
    return this.callService.processAudio(callId, file);
  }

  // ─── GET /call/leads ────────────────────────────────────────────────────

  @Get('call/leads')
  async getLeads() {
    return this.callService.getLeadsByType();
  }

  // ─── GET /call/mock-audio/list ──────────────────────────────────────────

  @Get('call/mock-audio/list')
  getMockAudioList() {
    return { files: this.callService.getMockAudioList() };
  }

  // ─── GET /call (all calls) ───────────────────────────────────────────────

  @Get('call')
  async getAllCalls() {
    return this.callService.getAllCalls();
  }

  // ─── GET /call/:id ────────────────────────────────────────────────────────

  @Get('call/:id')
  async getCall(@Param('id') id: string) {
    return this.callService.getCallById(id);
  }

  // ─── GET /call/:id/history ────────────────────────────────────────────────

  @Get('call/:id/history')
  async getCallHistory(@Param('id') id: string) {
    return this.callService.getCallHistory(id);
  }

  // ─── POST /call/respond ──────────────────────────────────────────────────

  @Post('call/respond')
  @HttpCode(HttpStatus.OK)
  async respond(@Body() dto: RespondDto) {
    return this.callService.respondToText(dto.callId, dto.transcript);
  }

  // ─── DELETE /call/:id ────────────────────────────────────────────────────

  @Delete('call/:id')
  async deleteCall(@Param('id') id: string) {
    return this.callService.deleteCall(id);
  }
}
