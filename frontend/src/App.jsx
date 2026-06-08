import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Toast from './components/Toast';
import Dashboard from './pages/Dashboard';
import Simulator from './pages/Simulator';
import LeadBoard from './pages/LeadBoard';
import CallHistory from './pages/CallHistory';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [toasts, setToasts] = useState([]);

  const addToast = (message, type = 'info', duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration);
  };

  const removeToast = (id) => setToasts(prev => prev.filter(t => t.id !== id));

  const navigate = (page) => setActivePage(page);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <Dashboard onNavigate={navigate} />;
      case 'simulator': return <Simulator toast={addToast} />;
      case 'leads':     return <LeadBoard onNavigate={navigate} />;
      case 'history':   return <CallHistory />;
      default:          return <Dashboard onNavigate={navigate} />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar activePage={activePage} onNavigate={navigate} />
      <main className="main-content">
        {renderPage()}
      </main>
      <Toast toasts={toasts} onRemove={removeToast} />
    </div>
  );
}
