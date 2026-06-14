'use client';

/**
 * DownloadDesktopButton.tsx
 *
 * Drop this into your account settings page (App Router).
 * Shows a "Download MotionEase for Premiere" button with a Windows installer link.
 *
 * Usage:
 *   import DownloadDesktopButton from '@/components/DownloadDesktopButton';
 *   <DownloadDesktopButton />
 */

import { useState } from 'react';

const PLATFORMS = [
  {
    id: 'windows',
    label: 'Windows (Premiere Pro 2026)',
    icon: '🪟',
    description: 'Windows 10/11 · 64-bit · ~45 MB',
  },
  // Uncomment when macOS support ships:
  // { id: 'mac', label: 'macOS (coming soon)', icon: '🍎', description: '', disabled: true },
];

export default function DownloadDesktopButton() {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleDownload = async (platformId: string) => {
    setDownloading(platformId);
    setOpen(false);

    try {
      // This route validates the session and redirects to the installer URL
      window.location.href = `/api/desktop/download?platform=${platformId}`;
    } finally {
      // Small delay so the button doesn't snap back before navigation starts
      setTimeout(() => setDownloading(null), 2000);
    }
  };

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      {/* Primary button */}
      <button
        onClick={() => setOpen(o => !o)}
        disabled={!!downloading}
        style={styles.primaryBtn}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {downloading ? (
          <>
            <span style={styles.spinner} />
            Starting download…
          </>
        ) : (
          <>
            ⬇ Download MotionEase for Premiere
            <span style={{ marginLeft: 8, fontSize: 10 }}>▼</span>
          </>
        )}
      </button>

      {/* Dropdown */}
      {open && !downloading && (
        <>
          {/* Backdrop */}
          <div style={styles.backdrop} onClick={() => setOpen(false)} />

          <ul style={styles.dropdown} role="listbox">
            {PLATFORMS.map(p => (
              <li key={p.id} style={styles.option} role="option">
                <button
                  style={styles.optionBtn}
                  onClick={() => handleDownload(p.id)}
                  disabled={'disabled' in p && p.disabled}
                >
                  <span style={styles.optionIcon}>{p.icon}</span>
                  <span>
                    <span style={styles.optionLabel}>{p.label}</span>
                    <span style={styles.optionDesc}>{p.description}</span>
                  </span>
                </button>
              </li>
            ))}

            <li style={styles.divider} />

            <li style={styles.footerItem}>
              <span style={styles.footerText}>
                Requires Premiere Pro 2026 (v25+) ·{' '}
                <a href="https://motionease.app/docs/desktop" style={styles.link} target="_blank" rel="noreferrer">
                  Setup guide
                </a>
              </span>
            </li>
          </ul>
        </>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    background: '#0070f3',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    padding: '10px 18px',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    userSelect: 'none',
  },
  spinner: {
    display: 'inline-block',
    width: 14,
    height: 14,
    border: '2px solid rgba(255,255,255,0.3)',
    borderTop: '2px solid #fff',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 9,
  },
  dropdown: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    left: 0,
    zIndex: 10,
    background: '#1a1a1a',
    border: '1px solid #2a2a2a',
    borderRadius: 10,
    padding: '6px 0',
    minWidth: 280,
    listStyle: 'none',
    boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
  },
  option: { display: 'block' },
  optionBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    background: 'transparent',
    border: 'none',
    color: '#e8e8e8',
    padding: '10px 16px',
    cursor: 'pointer',
    textAlign: 'left',
    borderRadius: 0,
  },
  optionIcon: { fontSize: 22, flexShrink: 0 },
  optionLabel: { display: 'block', fontSize: 13, fontWeight: 600 },
  optionDesc: { display: 'block', fontSize: 11, color: '#888', marginTop: 2 },
  divider: { height: 1, background: '#2a2a2a', margin: '4px 0' },
  footerItem: { padding: '6px 16px' },
  footerText: { fontSize: 11, color: '#666' },
  link: { color: '#0070f3', textDecoration: 'none' },
};
