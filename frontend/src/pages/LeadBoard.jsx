import { useState, useEffect } from 'react';
import { getLeads, getCall } from '../api';
import { RefreshCw } from 'lucide-react';

function LeadCard({ call, onClick }) {
  const ed = call.extractedData || {};
  return (
    <div className="lead-card" onClick={() => onClick(call)}>
      <div className="lead-card-name">
        {ed.name || `Call ${call.callId?.slice(-8)}`}
      </div>
      <div className="lead-card-meta">
        {ed.location && ` ${ed.location}`}
        {ed.budget && ` ·  ${ed.budget}`}
      </div>
      {ed.timeline && (
        <div className="lead-card-meta" style={{ marginTop: 2 }}>
          ⏰ {ed.timeline}
        </div>
      )}
      <div className="lead-card-score">
        <div className="score-bar" style={{ marginTop: 6 }}>
          <div
            className={`score-fill ${call.leadType?.toLowerCase()}`}
            style={{ width: `${call.leadScore || 0}%` }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <span className="intent-badge">{call.intent}</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Score: {call.leadScore}</span>
        </div>
      </div>
    </div>
  );
}

function DetailModal({ call, onClose }) {
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    if (call) {
      getCall(call.callId).then(setDetail).catch(console.error);
    }
  }, [call]);

  if (!call) return null;
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 1000, backdropFilter: 'blur(4px)'
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 16, padding: 24, width: 500, maxHeight: '80vh',
          overflow: 'auto'
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {call.extractedData?.name || 'Unknown Caller'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{call.callId}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <span className={`lead-badge ${call.leadType}`}>{call.leadType}</span>
          <span className="intent-badge">{call.intent}</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Score: {call.leadScore}/100</span>
        </div>

        {/* Conversation History */}
        {detail?.messages?.length > 0 && (
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Conversation
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {detail.messages.map((msg, i) => (
                <div key={i} style={{
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: msg.role === 'user' ? 'rgba(6,182,212,0.1)' : 'rgba(99,102,241,0.1)',
                  border: `1px solid ${msg.role === 'user' ? 'rgba(6,182,212,0.2)' : 'rgba(99,102,241,0.2)'}`,
                  fontSize: 13
                }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>
                    {msg.role === 'user' ? '👤 Caller' : '🤖 Agent'}
                  </div>
                  {msg.text}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LeadBoard({ onNavigate }) {
  const [leads, setLeads] = useState({ hot: [], warm: [], cold: [], total: 0 });
  const [selectedCall, setSelectedCall] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await getLeads();
      setLeads(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const columns = [
    { key: 'hot', label: 'Hot Leads', icon: '🔥', cls: 'hot-col', color: 'var(--hot)', items: leads.hot || [] },
    { key: 'warm', label: 'Warm Leads', icon: '🌡️', cls: 'warm-col', color: 'var(--warm)', items: leads.warm || [] },
    { key: 'cold', label: 'Cold Leads', icon: '❄️', cls: 'cold-col', color: 'var(--cold)', items: leads.cold || [] },
  ];

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 className="page-title">👥 Lead Board</h1>
            <p className="page-subtitle">{leads.total || 0} total leads classified by AI agent</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Summary Row */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        {columns.map(col => (
          <div key={col.key} style={{
            flex: 1, background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 10, padding: '12px 16px',
            display: 'flex', alignItems: 'center', gap: 12
          }}>
            <span style={{ fontSize: 24 }}>{col.icon}</span>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: col.color }}>{col.items.length}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{col.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Kanban Board */}
      <div className="lead-kanban">
        {columns.map(col => (
          <div key={col.key} className={`lead-column ${col.cls}`}>
            <div className="lead-column-header">
              <div className="lead-column-title">
                <span>{col.icon}</span> {col.label}
              </div>
              <span className="lead-count-badge">{col.items.length}</span>
            </div>
            <div className="lead-cards-list">
              {col.items.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)', fontSize: 12 }}>
                  No {col.key} leads yet
                </div>
              ) : (
                col.items.map(c => (
                  <LeadCard key={c.callId} call={c} onClick={setSelectedCall} />
                ))
              )}
            </div>
          </div>
        ))}
      </div>

      <DetailModal call={selectedCall} onClose={() => setSelectedCall(null)} />
    </div>
  );
}
