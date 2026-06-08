import { useState, useEffect } from 'react';
import { getLeads, getHealth, getAllCalls } from '../api';
import { socket } from '../socket';
import { Flame, Thermometer, Snowflake, PhoneCall, Activity, RefreshCw } from 'lucide-react';

function StatCard({ className, label, value, sub, icon: Icon, color }) {
  return (
    <div className={`stat-card ${className}`}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value">{value}</div>
          <div className="stat-sublabel">{sub}</div>
        </div>
        <div style={{
          width: 40, height: 40, borderRadius: 10,
          background: 'var(--bg-glass)',
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <Icon size={20} color={color} />
        </div>
      </div>
    </div>
  );
}

function RecentCallRow({ call, onClick }) {
  const lt = call.leadType || 'UNQUALIFIED';
  return (
    <tr onClick={() => onClick(call)}>
      <td><span className="call-id-cell">{call.callId}</span></td>
      <td>{call.extractedData?.name || <span style={{ color: 'var(--text-muted)' }}>Unknown</span>}</td>
      <td>
        <span className={`lead-badge ${lt}`}>
          {lt === 'HOT' ? '🔥' : lt === 'WARM' ? '🌡️' : lt === 'COLD' ? '❄️' : '⚪'} {lt}
        </span>
      </td>
      <td><span className="intent-badge">{call.intent || 'UNKNOWN'}</span></td>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="score-bar" style={{ width: 60 }}>
            <div
              className={`score-fill ${lt.toLowerCase()}`}
              style={{ width: `${call.leadScore || 0}%` }}
            />
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{call.leadScore || 0}</span>
        </div>
      </td>
      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        {new Date(call.createdAt).toLocaleString()}
      </td>
    </tr>
  );
}

export default function Dashboard({ onNavigate }) {
  const [leads, setLeads] = useState({ hot: [], warm: [], cold: [], total: 0 });
  const [health, setHealth] = useState(null);
  const [allCalls, setAllCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [liveEvents, setLiveEvents] = useState([]);

  const loadData = async () => {
    try {
      const [l, h, c] = await Promise.all([getLeads(), getHealth(), getAllCalls()]);
      setLeads(l);
      setHealth(h);
      setAllCalls(Array.isArray(c) ? c : []);
    } catch (e) {
      console.error('Dashboard load error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 8000);

    // Live event feed
    const pushEvent = (label, data) => {
      setLiveEvents(prev => [{
        id: Date.now(),
        label,
        callId: data.callId,
        time: new Date().toLocaleTimeString(),
      }, ...prev].slice(0, 8));
    };

    socket.on('call.started', d => pushEvent('📞 Call Started', d));
    socket.on('stt.transcript', d => pushEvent('📝 Transcribed', d));
    socket.on('ai.response', d => {
      pushEvent('🤖 AI Response', d);
      loadData(); // refresh stats
    });
    socket.on('lead.updated', d => pushEvent('📊 Lead Updated', d));

    return () => {
      clearInterval(interval);
      socket.off('call.started');
      socket.off('stt.transcript');
      socket.off('ai.response');
      socket.off('lead.updated');
    };
  }, []);

  const hotCount = leads.hot?.length || 0;
  const warmCount = leads.warm?.length || 0;
  const coldCount = leads.cold?.length || 0;
  const totalCount = leads.total || 0;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 className="page-title">📊 Dashboard</h1>
            <p className="page-subtitle">Real-time overview of all voice agent activity</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {health && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: health.redis === 'connected' ? 'var(--success-bg)' : 'var(--error-bg)',
                border: `1px solid ${health.redis === 'connected' ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                borderRadius: 8, padding: '6px 12px', fontSize: 12
              }}>
                <span style={{ color: health.redis === 'connected' ? 'var(--success)' : 'var(--error)' }}>
                  {health.redis === 'connected' ? '🟢' : '🔴'}
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>Redis {health.redis}</span>
              </div>
            )}
            <button className="btn btn-ghost btn-sm" onClick={loadData}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="stats-grid">
        <StatCard className="hot" label="Hot Leads" value={hotCount} sub="Ready to buy now"
          icon={Flame} color="var(--hot)" />
        <StatCard className="warm" label="Warm Leads" value={warmCount} sub="Exploring options"
          icon={Thermometer} color="var(--warm)" />
        <StatCard className="cold" label="Cold Leads" value={coldCount} sub="Just browsing"
          icon={Snowflake} color="var(--cold)" />
        <StatCard className="total" label="Total Calls" value={totalCount} sub="All sessions"
          icon={PhoneCall} color="var(--accent-primary)" />
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        {/* Recent Calls */}
        <div className="card" style={{ gridColumn: 'span 1' }}>
          <div className="card-title">
            <PhoneCall size={14} /> Recent Calls
          </div>
          {allCalls.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📞</div>
              <div className="empty-state-title">No calls yet</div>
              <div className="empty-state-text">Go to Call Simulator to start</div>
            </div>
          ) : (
            <table className="calls-table">
              <thead>
                <tr>
                  <th>Call ID</th>
                  <th>Name</th>
                  <th>Lead</th>
                  <th>Intent</th>
                  <th>Score</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {allCalls.slice(0, 6).map(c => (
                  <RecentCallRow key={c.callId} call={c} onClick={() => onNavigate('simulator', c.callId)} />
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Live Event Feed */}
        <div className="card">
          <div className="card-title">
            <Activity size={14} />
            <span className="live-dot" style={{ marginLeft: 4 }} />
            Live Events
          </div>
          {liveEvents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-muted)', fontSize: 13 }}>
              Waiting for events...
              <div style={{ fontSize: 28, marginTop: 12 }}>📡</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {liveEvents.map(ev => (
                <div key={ev.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  background: 'var(--bg-glass)', border: '1px solid var(--border)',
                  borderRadius: 8, padding: '8px 12px',
                  animation: 'slideUp 0.3s ease'
                }}>
                  <div>
                    <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{ev.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{ev.callId}</div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ev.time}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="card-title">⚡ Quick Actions</div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-primary" onClick={() => onNavigate('simulator')}>
            <PhoneCall size={15} /> New Simulated Call
          </button>
          <button className="btn btn-ghost" onClick={() => onNavigate('leads')}>
            <Activity size={15} /> View Lead Board
          </button>
          <button className="btn btn-ghost" onClick={() => onNavigate('history')}>
            View All History
          </button>
        </div>
      </div>
    </div>
  );
}
