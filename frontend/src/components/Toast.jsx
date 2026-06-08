import { useEffect, useRef } from 'react';

export default function Toast({ toasts, onRemove }) {
  return (
    <div className="toast-container">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`toast ${t.type}`}
          onClick={() => onRemove(t.id)}
          style={{ cursor: 'pointer' }}
        >
          <span>{t.type === 'success' ? '✅' : t.type === 'error' ? '❌' : 'ℹ️'}</span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

// Hook
export function useToast() {
  const toastsRef = useRef([]);
  const setToastsRef = useRef(null);

  function addToast(message, type = 'info', duration = 4000) {
    const id = Date.now();
    if (setToastsRef.current) {
      setToastsRef.current(prev => [...prev, { id, message, type }]);
      setTimeout(() => {
        if (setToastsRef.current) {
          setToastsRef.current(prev => prev.filter(t => t.id !== id));
        }
      }, duration);
    }
  }

  return { addToast, setToastsRef };
}
