import { io } from 'socket.io-client';

const BACKEND_URL = 'http://localhost:3001';

export const socket = io(BACKEND_URL, {
  path: '/call/live',
  transports: ['websocket', 'polling'],
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

export default BACKEND_URL;
