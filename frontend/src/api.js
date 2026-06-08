import axios from 'axios';

const BACKEND_URL = 'http://localhost:3001';

const api = axios.create({ baseURL: BACKEND_URL });

// ─── Call API ───────────────────────────────────────────────────────────────

export const startCall = (callerName = '') =>
  api.post('/call/start', { callerName }).then(r => r.data);

export const uploadAudio = (callId, file, onUploadProgress) => {
  const form = new FormData();
  form.append('audio', file);
  return api.post(`/call/audio?callId=${callId}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  }).then(r => r.data);
};

export const getCall = (callId) =>
  api.get(`/call/${callId}`).then(r => r.data);

export const getAllCalls = () =>
  api.get('/call').then(r => r.data);

export const getCallHistory = (callId) =>
  api.get(`/call/${callId}/history`).then(r => r.data);

export const respondToCall = (callId, transcript) =>
  api.post('/call/respond', { callId, transcript }).then(r => r.data);

export const getLeads = () =>
  api.get('/call/leads').then(r => r.data);

export const deleteCall = (callId) =>
  api.delete(`/call/${callId}`).then(r => r.data);

export const getHealth = () =>
  api.get('/health').then(r => r.data);

export { BACKEND_URL };
export default api;
