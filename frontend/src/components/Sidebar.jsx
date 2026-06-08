import { useState, useEffect } from 'react';
import {
  Phone, LayoutDashboard, History, Users, Activity,
  Mic, Radio
} from 'lucide-react';
import { socket } from '../socket';

export default function Sidebar({ activePage, onNavigate }) {
  const [wsConnected, setWsConnected] = useState(false);

  useEffect(() => {
    setWsConnected(socket.connected);
    const onConnect = () => setWsConnected(true);
    const onDisconnect = () => setWsConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'simulator', label: 'Call Simulator', icon: Phone },
    { id: 'leads', label: 'Lead Board', icon: Users },
    { id: 'history', label: 'Call History', icon: History },
  ];

  return (
    <nav className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-icon">🎙️</div>
        <span className="logo-text">VoiceAgent</span>
      </div>

      <div className="nav-section-title">Navigation</div>

      {navItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={`nav-item ${activePage === id ? 'active' : ''}`}
          onClick={() => onNavigate(id)}
        >
          <Icon className="nav-icon" size={16} />
          {label}
        </button>
      ))}

      <div className="ws-status">
        <div className="ws-status-text">
          <span className={`ws-status-dot ${wsConnected ? 'connected' : 'disconnected'}`} />
          {wsConnected ? 'Live Connected' : 'Disconnected'}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
          WebSocket {wsConnected ? 'active' : 'reconnecting...'}
        </div>
      </div>
    </nav>
  );
}
