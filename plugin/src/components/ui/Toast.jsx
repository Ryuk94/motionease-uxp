import React, { createContext, useContext, useCallback, useState, useRef } from 'react';
import { color, radius, space, font, shadow } from '../../theme';
import Icon from './Icon';

/**
 * Toast.jsx — a lightweight, self-contained notification system.
 * Wrap the tree in <ToastProvider> and call `useToast().push({...})`.
 */

const ToastContext = createContext({ push: () => {}, dismiss: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const TONES = {
  success: { fg: color.success, bg: color.successSoft, Icon: Icon.Check },
  error: { fg: color.danger, bg: color.dangerSoft, Icon: Icon.Alert },
  info: { fg: color.info, bg: 'rgba(74,168,255,0.12)', Icon: Icon.Bolt },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    ({ tone = 'info', title, message, duration = 4200 }) => {
      const id = ++idRef.current;
      setToasts((list) => [...list, { id, tone, title, message }]);
      if (duration > 0) setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <div
        style={{
          position: 'fixed',
          left: space.md,
          right: space.md,
          bottom: space.lg,
          display: 'flex',
          flexDirection: 'column',
          gap: space.sm,
          pointerEvents: 'none',
          zIndex: 1000,
        }}
      >
        {toasts.map((t) => {
          const tone = TONES[t.tone] || TONES.info;
          const ToneIcon = tone.Icon;
          return (
            <div
              key={t.id}
              onClick={() => dismiss(t.id)}
              style={{
                pointerEvents: 'auto',
                display: 'flex',
                alignItems: 'flex-start',
                gap: space.sm,
                padding: '10px 12px',
                background: color.bg3,
                border: `1px solid ${color.border}`,
                borderLeft: `3px solid ${tone.fg}`,
                borderRadius: radius.md,
                boxShadow: shadow.md,
                cursor: 'pointer',
                animation: 'me-toast-in 0.24s cubic-bezier(0.4,0,0.2,1)',
              }}
            >
              <span style={{ color: tone.fg, marginTop: 1, flexShrink: 0 }}>
                <ToneIcon size={16} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                {t.title && (
                  <div style={{ fontSize: font.size.md, fontWeight: font.weight.semibold, color: color.text }}>
                    {t.title}
                  </div>
                )}
                {t.message && (
                  <div style={{ fontSize: font.size.sm, color: color.textMuted, marginTop: t.title ? 2 : 0, wordBreak: 'break-word' }}>
                    {t.message}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
