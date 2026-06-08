import { useEffect, useRef } from 'react';
import { Bot, User } from 'lucide-react';

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function TranscriptFeed({ messages }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!messages || messages.length === 0) {
    return (
      <div className="transcript-empty">
        <div style={{ fontSize: 36, marginBottom: 12 }}>💬</div>
        <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
          No conversation yet
        </div>
        <div>Upload an audio file to start the call simulation</div>
      </div>
    );
  }

  return (
    <div className="transcript-feed">
      {messages.map((msg, idx) => (
        <div key={idx} className={`transcript-msg ${msg.role}`}>
          <div className={`msg-avatar ${msg.role}-avatar`}>
            {msg.role === 'user' ? <User size={14} color="#fff" /> : <Bot size={14} color="#fff" />}
          </div>
          <div>
            <div className="msg-bubble">{msg.text}</div>
            {msg.timestamp && (
              <div className="msg-time">{formatTime(msg.timestamp)}</div>
            )}
          </div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
