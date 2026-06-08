import { useState, useEffect } from 'react';
import { getAllCalls, getCallHistory, deleteCall } from '../api';
import { RefreshCw, Trash2, ChevronDown, ChevronUp, Search } from 'lucide-react';

function TimelineMsg({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div style={{
      display: 'flex', gap: 10, alignItems: 'flex-start',
      padding: '6px 0',
      borderLeft: `2px solid ${isUser ? 'rgba(6,182,212,0.4)' : 'rgba(99,102,241,0.4)'}`,
      paddingLeft: 14, marginLeft: 8
    }}>
      <div style={{
        width: 24, height: 24, borderRadius: '50%',
        background: isUser ? 'rgba(6,182,212,0.2)' : 'rgba(99,102,241,0.2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, flexShrink: 0, marginTop: 2
      }}>
        {isUser ? '👤' : '🤖'}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>
          {isUser ? 'Caller' : 'AI Agent'} · {new Date(msg.timestamp).toLocaleTimeString()}
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5 }}>{msg.text}</div>
      </div>
    </div>
  );
}

function CallRow({ call, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const lt = call.leadType || 'UNQUALIFIED';

  const toggleExpand = async () => {
    if (!expanded && history.length === 0) {
      setLoadingHistory(true);
      try {
        const h = await getCallHistory(call.callId);
        setHistory(h);
      } catch (e) { /* silent */ }
      finally { setLoadingHistory(false); }
    }
    setExpanded(!expanded);
  };

  return (
    <>
      <tr onClick={toggleExpand} style={{ cursor: 'pointer' }}>
        <td>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span className="call-id-cell">{call.callId}</span>
          </div>
        </td>
        <td>{call.extractedData?.name || '—'}</td>
        <td>
          <span className={`lead-badge ${lt}`}>
            {lt === 'HOT' ? '🔥' : lt === 'WARM' ? '🌡️' : '❄️'} {lt}
          </span>
        </td>
        <td><span className="intent-badge">{call.intent || '—'}</span></td>
        <td>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className="score-bar" style={{ width: 48 }}>
              <div
                className={`score-fill ${lt.toLowerCase()}`}
                style={{ width: `${call.leadScore || 0}%` }}
              />
            </div>
            <span style={{ fontSize: 12 }}>{call.leadScore || 0}</span>
          </div>
        </td>
        <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {new Date(call.createdAt).toLocaleString()}
        </td>
        <td>
          <button
            className="btn btn-ghost btn-sm"
            style={{ padding: '4px 8px', color: 'var(--error)' }}
            onClick={e => { e.stopPropagation(); onDelete(call.callId); }}
          >
            <Trash2 size={12} />
          </button>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={7} style={{ padding: '0 16px 16px', background: 'var(--bg-secondary)' }}>
            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              borderRadius: 10, padding: 16, marginTop: 8
            }}>
              {/* Extracted data row */}
              {call.extractedData && (
                <div style={{ display: 'flex', gap: 16, marginBottom: 14, flexWrap: 'wrap' }}>
                  {Object.entries(call.extractedData).filter(([,v]) => v).map(([k, v]) => (
                    <div key={k} style={{ fontSize: 12 }}>
                      <span style={{ color: 'var(--text-muted)', textTransform: 'uppercase', fontSize: 10 }}>{k}: </span>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{v}</span>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 600 }}>
                CONVERSATION TIMELINE
              </div>

              {loadingHistory ? (
                <div style={{ textAlign: 'center', padding: 16, color: 'var(--text-muted)' }}>Loading...</div>
              ) : history.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No messages recorded</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {history.map((msg, i) => <TimelineMsg key={i} msg={msg} />)}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function CallHistory() {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await getAllCalls();
      setCalls(Array.isArray(data) ? data : []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (callId) => {
    if (!confirm(`Delete call ${callId}?`)) return;
    try {
      await deleteCall(callId);
      setCalls(prev => prev.filter(c => c.callId !== callId));
    } catch (e) { alert(e.message); }
  };

  const filtered = calls.filter(c =>
    !search ||
    c.callId.toLowerCase().includes(search.toLowerCase()) ||
    (c.extractedData?.name || '').toLowerCase().includes(search.toLowerCase()) ||
    (c.intent || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 className="page-title">📋 Call History</h1>
            <p className="page-subtitle">{calls.length} total sessions · Click a row to view transcript</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="card">
        {/* Search */}
        <div style={{ marginBottom: 16, position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            className="input-field"
            style={{ paddingLeft: 34 }}
            placeholder="Search by call ID, name, intent..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📋</div>
            <div className="empty-state-title">{search ? 'No matching calls' : 'No call history yet'}</div>
            <div className="empty-state-text">Start a simulated call to see history here</div>
          </div>
        ) : (
          <table className="calls-table">
            <thead>
              <tr>
                <th>Call ID</th>
                <th>Name</th>
                <th>Lead Type</th>
                <th>Intent</th>
                <th>Score</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(c => (
                <CallRow key={c.callId} call={c} onDelete={handleDelete} />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
