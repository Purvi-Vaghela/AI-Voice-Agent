import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { CallService } from './call.service';

@WebSocketGateway({
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  namespace: '/',
  path: '/call/live',
})
export class CallGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleInit
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(CallGateway.name);

  constructor(private readonly callService: CallService) {}

  onModuleInit() {
    // Register the event emitter so CallService can push WS events
    this.callService.registerEventEmitter((event, payload) => {
      this.broadcast(event, payload);
    });
  }

  afterInit(server: Server) {
    this.logger.log('🔌 WebSocket Gateway initialized at /call/live');
  }

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
    client.emit('connected', { message: 'Connected to Voice Agent WS', clientId: client.id });
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  // ─── Broadcast to all connected clients ────────────────────────────────

  broadcast(event: string, payload: any) {
    this.server.emit(event, { ...payload, timestamp: new Date().toISOString() });
    this.logger.debug(`📡 WS Broadcast → ${event}: ${JSON.stringify(payload).substring(0, 100)}`);
  }

  // ─── Subscribe to a specific call room ────────────────────────────────

  @SubscribeMessage('join.call')
  handleJoinCall(
    @MessageBody() data: { callId: string },
    @ConnectedSocket() client: Socket,
  ) {
    client.join(`call:${data.callId}`);
    this.logger.log(`Client ${client.id} joined room: call:${data.callId}`);
    client.emit('joined.call', { callId: data.callId });
  }

  @SubscribeMessage('leave.call')
  handleLeaveCall(
    @MessageBody() data: { callId: string },
    @ConnectedSocket() client: Socket,
  ) {
    client.leave(`call:${data.callId}`);
    client.emit('left.call', { callId: data.callId });
  }

  // ─── Ping/Pong for connection health ──────────────────────────────────

  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: Socket) {
    client.emit('pong', { timestamp: new Date().toISOString() });
  }

  // ─── Broadcast to a specific call room ────────────────────────────────

  broadcastToCall(callId: string, event: string, payload: any) {
    this.server
      .to(`call:${callId}`)
      .emit(event, { ...payload, timestamp: new Date().toISOString() });
  }
}
