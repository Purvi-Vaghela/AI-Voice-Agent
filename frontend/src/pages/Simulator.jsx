import { useState, useEffect, useRef } from 'react';
import { startCall, uploadAudio, respondToCall, getCall } from '../api';
import { socket } from '../socket';
import TranscriptFeed from '../components/TranscriptFeed';
import {
  Phone, PhoneOff, Upload, Mic, Bot, Send,
  Flame, Thermometer, Snowflake, MapPin,
  DollarSign, Clock, User, Volume2
} from 'lucide-react';

const PIPELINE_STEPS = [
  { id: 'start', label: 'Session' },
  { id: 'upload', label: 'Upload' },
  { id: 'stt', label: 'STT' },
  { id: 'ai', label: 'AI Agent' },
  { id: 'tts', label: 'TTS' },
  { id: 'done', label: 'Complete' },
];

function PipelineProgress({ activeStep }) {
  const stepIndex = PIPELINE_STEPS.findIndex(s => s.id === activeStep);
  return (
    <div className="pipeline-steps">
      {PIPELINE_STEPS.map((step, idx) => (
        <div
          key={step.id}
          className={`pipeline-step ${idx < stepIndex ? 'done' : idx === stepIndex ? 'active' : ''}`}
        >
          <div className="step-dot">
            {idx < stepIndex ? '✓' : idx + 1}
          </div>
          <div className="step-label">{step.label}</div>
        </div>
      ))}
    </div>
  );
}

function LeadInfoPanel({ callData }) {
  if (!callData) return null;
  const { state } = callData;
  const lt = state?.leadType || 'UNQUALIFIED';
  const ed = state?.extractedData || {};

  const icons = { HOT: '🔥', WARM: '🌡️', COLD: '❄️', UNQUALIFIED: '⚪' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Lead Type */}
      <div style={{
        background: lt === 'HOT' ? 'var(--hot-bg)' : lt === 'WARM' ? 'var(--warm-bg)' : 'var(--cold-bg)',
        border: `1px solid ${lt === 'HOT' ? 'var(--hot-border)' : lt === 'WARM' ? 'var(--warm-border)' : 'var(--cold-border)'}`,
        borderRadius: 12, padding: '16px 20px', textAlign: 'center'
      }}>
        <div style={{ fontSize: 32, marginBottom: 6 }}>{icons[lt]}</div>
        <div style={{
          fontSize: 20, fontWeight: 800,
          color: lt === 'HOT' ? 'var(--hot)' : lt === 'WARM' ? 'var(--warm)' : 'var(--cold)'
        }}>
          {lt} LEAD
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
          Score: {state?.leadScore || 0}/100
        </div>
        <div className="score-bar" style={{ marginTop: 8, width: '100%' }}>
          <div
            className={`score-fill ${lt.toLowerCase()}`}
            style={{ width: `${state?.leadScore || 0}%` }}
          />
        </div>
      </div>

      {/* Intent */}
      <div style={{
        background: 'var(--bg-glass)', border: '1px solid var(--border)',
        borderRadius: 10, padding: '12px 14px'
      }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>DETECTED INTENT</div>
        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{state?.intent || '—'}</div>
      </div>

      {/* Extracted Data */}
      <div style={{
        background: 'var(--bg-glass)', border: '1px solid var(--border)',
        borderRadius: 10, padding: '12px 14px'
      }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>EXTRACTED INFO</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[
            { icon: User, key: 'name', label: 'Name', value: ed.name },
            { icon: DollarSign, key: 'budget', label: 'Budget', value: ed.budget },
            { icon: Clock, key: 'timeline', label: 'Timeline', value: ed.timeline },
            { icon: MapPin, key: 'location', label: 'Location', value: ed.location },
          ].map(({ icon: Icon, key, label, value }) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon size={13} color="var(--text-muted)" />
              <span style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 52 }}>{label}</span>
              <span style={{ fontSize: 13, color: value ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {value || '—'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Simulator({ toast }) {
  const [callId, setCallId] = useState(null);
  const [callActive, setCallActive] = useState(false);
  const [callerName, setCallerName] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [pipelineStep, setPipelineStep] = useState('');
  const [messages, setMessages] = useState([]);
  const [callData, setCallData] = useState(null);
  const [responseAudioUrl, setResponseAudioUrl] = useState(null);
  const [manualText, setManualText] = useState('');
  const [sendingManual, setSendingManual] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const audioRef = useRef(null);

  // Listen to WebSocket events
  useEffect(() => {
    if (!callId) return;
    socket.emit('join.call', { callId });

    const onStatus = d => {
      if (d.callId !== callId) return;
      const map = {
        TRANSCRIBING: 'stt', PROCESSING: 'ai', RESPONDING: 'tts', COMPLETED: 'done'
      };
      if (map[d.status]) setPipelineStep(map[d.status]);
    };

    const onTranscript = d => {
      if (d.callId !== callId) return;
      // 'manual' source messages are added optimistically in handleManualSend — skip them here
      if (d.source === 'manual') return;
      setPipelineStep('stt');
      setMessages(prev => [...prev, { role: 'user', text: d.text, timestamp: new Date().toISOString() }]);
    };

    const onAiResponse = d => {
      if (d.callId !== callId) return;
      setPipelineStep('ai');
      setMessages(prev => [...prev, { role: 'agent', text: d.text, timestamp: new Date().toISOString() }]);
      setCallData(prev => ({
        ...prev,
        state: {
          ...(prev?.state || {}),
          leadType: d.leadType,
          leadScore: d.leadScore,
          intent: d.intent,
          extractedData: d.extractedData,
        }
      }));
    };

    const onTtsReady = d => {
      if (d.callId !== callId) return;
      setPipelineStep('done');
      if (d.audioUrl) {
        setResponseAudioUrl(`http://localhost:3001${d.audioUrl}`);
      }
      setProcessing(false);
      setUploadProgress(0);
    };

    socket.on('call.status', onStatus);
    socket.on('stt.transcript', onTranscript);
    socket.on('ai.response', onAiResponse);
    socket.on('tts.ready', onTtsReady);

    return () => {
      socket.emit('leave.call', { callId });
      socket.off('call.status', onStatus);
      socket.off('stt.transcript', onTranscript);
      socket.off('ai.response', onAiResponse);
      socket.off('tts.ready', onTtsReady);
    };
  }, [callId]);

  const handleStartCall = async () => {
    try {
      setPipelineStep('start');
      const res = await startCall(callerName);
      setCallId(res.callId);
      setCallActive(true);
      setMessages([]);
      setCallData(null);
      setResponseAudioUrl(null);
      setPipelineStep('upload');
      toast('✅ Call session started: ' + res.callId, 'success');
    } catch (e) {
      toast('❌ Failed to start call: ' + e.message, 'error');
    }
  };

  const handleUploadAudio = async () => {
    if (!audioFile || !callId) return;
    setProcessing(true);
    setPipelineStep('stt');
    setUploadProgress(0);
    try {
      const result = await uploadAudio(callId, audioFile, (e) => {
        if (e.total) setUploadProgress(Math.round((e.loaded / e.total) * 100));
      });
      toast('🎙️ Audio processed successfully', 'success');
      // Update call data from result
      setCallData({
        state: {
          leadType: result.leadType,
          leadScore: result.leadScore,
          intent: result.intent,
          extractedData: result.extractedData,
        }
      });
    } catch (e) {
      toast('❌ Audio upload failed: ' + (e.response?.data?.message || e.message), 'error');
      setProcessing(false);
    }
  };

  const handleEndCall = () => {
    setCallActive(false);
    setCallId(null);
    setAudioFile(null);
    setPipelineStep('');
    setProcessing(false);
    setUploadProgress(0);
    toast('📵 Call ended', 'info');
  };

  const handleManualSend = async () => {
    if (!manualText.trim() || !callId) return;
    const textToSend = manualText.trim();
    // Optimistically add user message and clear input immediately
    setMessages(prev => [...prev, { role: 'user', text: textToSend, timestamp: new Date().toISOString() }]);
    setManualText('');
    setSendingManual(true);
    try {
      const result = await respondToCall(callId, textToSend);
      setCallData({
        state: {
          leadType: result.leadType,
          leadScore: result.leadScore,
          intent: result.intent,
          extractedData: result.extractedData,
        }
      });
      if (result.audioUrl) setResponseAudioUrl(`http://localhost:3001${result.audioUrl}`);
      toast('🤖 AI responded', 'success');
    } catch (e) {
      toast('❌ ' + e.message, 'error');
    } finally {
      setSendingManual(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && (file.name.endsWith('.mp3') || file.name.endsWith('.wav'))) {
      setAudioFile(file);
    } else {
      toast('⚠️ Please drop an MP3 or WAV file', 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">📞 Call Simulator</h1>
        <p className="page-subtitle">
          {callActive
            ? `Active call: ${callId}`
            : 'Start a simulated call by uploading an audio file'}
        </p>
      </div>

      <div className="simulator-grid">
        {/* Left Panel — Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Start Call */}
          <div className="card">
            <div className="card-title"><Phone size={14} /> Call Setup</div>

            {!callActive ? (
              <div>
                <div className="form-group">
                  <label className="input-label">Caller Name (optional)</label>
                  <input
                    className="input-field"
                    placeholder="e.g. John Doe"
                    value={callerName}
                    onChange={e => setCallerName(e.target.value)}
                  />
                </div>
                <button className="btn btn-primary" style={{ width: '100%' }} onClick={handleStartCall}>
                  <Phone size={15} /> Start Call Session
                </button>
              </div>
            ) : (
              <div>
                <div style={{
                  background: 'var(--success-bg)', border: '1px solid rgba(16,185,129,0.3)',
                  borderRadius: 10, padding: '10px 14px', marginBottom: 12,
                  display: 'flex', alignItems: 'center', gap: 8, fontSize: 13
                }}>
                  <span className="live-dot" />
                  <span style={{ color: 'var(--success)' }}>Call Active</span>
                  <span style={{ color: 'var(--text-muted)', marginLeft: 'auto', fontFamily: 'monospace', fontSize: 11 }}>
                    {callId}
                  </span>
                </div>
                <button className="btn btn-danger" style={{ width: '100%' }} onClick={handleEndCall}>
                  <PhoneOff size={15} /> End Call
                </button>
              </div>
            )}
          </div>

          {/* Pipeline Status */}
          {callActive && (
            <div className="card">
              <div className="card-title"><Bot size={14} /> Processing Pipeline</div>
              <PipelineProgress activeStep={pipelineStep} />
              {uploadProgress > 0 && uploadProgress < 100 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                    Uploading: {uploadProgress}%
                  </div>
                  <div className="score-bar">
                    <div className="score-fill hot" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Audio Upload */}
          {callActive && (
            <div className="card">
              <div className="card-title"><Upload size={14} /> Upload Audio File</div>
              <div
                className={`upload-zone ${dragOver ? 'drag-over' : ''} ${audioFile ? 'upload-file-selected' : ''}`}
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a"
                  onChange={e => setAudioFile(e.target.files[0])}
                />
                {!audioFile ? (
                  <>
                    <div className="upload-icon">🎵</div>
                    <div className="upload-text">Drop your MP3 here</div>
                    <div className="upload-subtext">or click to browse</div>
                    <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                      MP3, WAV, OGG • Max 50MB
                    </div>
                  </>
                ) : (
                  <>
                    <div className="upload-icon">✅</div>
                    <div className="upload-text">File selected</div>
                    <div className="upload-filename">{audioFile.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      {(audioFile.size / 1024).toFixed(1)} KB
                    </div>
                  </>
                )}
              </div>
              <button
                className="btn btn-primary"
                style={{ width: '100%', marginTop: 12 }}
                onClick={handleUploadAudio}
                disabled={!audioFile || processing}
              >
                {processing ? (
                  <><div className="spinner" /> Processing...</>
                ) : (
                  <><Mic size={15} /> Transcribe & Process</>
                )}
              </button>
            </div>
          )}

          {/* Manual Text Input */}
          {callActive && (
            <div className="card">
              <div className="card-title"><Send size={14} /> Manual Text Input</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
                Type a message directly to test the AI agent
              </div>
              <textarea
                className="input-field"
                rows={3}
                placeholder='e.g. "I want to buy a house in Albany under 500k"'
                value={manualText}
                onChange={e => setManualText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleManualSend())}
                style={{ resize: 'vertical' }}
              />
              <button
                className="btn btn-primary btn-sm"
                style={{ marginTop: 8 }}
                onClick={handleManualSend}
                disabled={!manualText.trim() || sendingManual}
              >
                {sendingManual ? <div className="spinner" /> : <Send size={13} />}
                {sendingManual ? 'Sending...' : 'Send to AI'}
                </button>
              </div>
            )}

            {/* Lead Info */}
            {/* {callData && (
            <div className="card">
              <div className="card-title">📊 Lead Analysis</div>
              <LeadInfoPanel callData={callData} />
            </div>
          )} */}
        </div>

        {/* Right Panel — Transcript */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ flex: 1 }}>
            <div className="card-title" style={{ justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                💬 Live Transcript
                {processing && <span className="live-dot" />}
              </span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace', fontWeight: 400 }}>
                {messages.length} messages
              </span>
            </div>
            <TranscriptFeed messages={messages} />
          </div>

          {/* Response Audio Player */}
          {responseAudioUrl && (
            <div className="card">
              <div className="card-title"><Volume2 size={14} /> AI Voice Response</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
                Click play to hear the agent's response
              </div>
              <div className="audio-player">
                <audio
                  ref={audioRef}
                  controls
                  src={responseAudioUrl}
                  style={{ width: '100%' }}
                  onError={() => toast('⚠️ Audio file not found (expected for mock mode)', 'info')}
                />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                🔊 {responseAudioUrl.split('/').pop()}
              </div>
            </div>
          )}

          {/* Quick test prompts */}
          {callActive && !processing && (
            <div className="card">
              <div className="card-title">⚡ Quick Test Prompts</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[
                  { label: '🔥 HOT buyer', text: 'I need to buy a house in Albany immediately, budget 400k, my name is Sarah' },
                  { label: '🌡️ WARM buyer', text: 'Exploring options to buy a property in Albany in the next 6 months' },
                  { label: '❄️ COLD lead', text: 'Just browsing, not sure if I want to buy anything right now' },
                  { label: '🏡 Seller', text: 'I want to sell my 3 bedroom house in Albany, thinking about listing it' },
                ].map(({ label, text }) => (
                  <button
                    key={label}
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                    onClick={() => setManualText(text)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
