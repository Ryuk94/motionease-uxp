import React from 'react';

export default function StatusBar({ serverOnline, user }) {
  return (
    <div style={styles.bar}>
      <span style={{ ...styles.dot, background: serverOnline ? '#4ade80' : '#ef4444' }} />
      <span style={styles.text}>
        {serverOnline ? 'Render server running' : 'Server offline'}
      </span>
      {user?.email && (
        <span style={styles.email}>{user.email}</span>
      )}
    </div>
  );
}

const styles = {
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '5px 14px',
    borderTop: '1px solid #2a2a2a',
    background: '#1a1a1a',
    fontSize: 10,
    color: '#666',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: '50%',
    flexShrink: 0,
  },
  text: { flex: 1 },
  email: {
    color: '#555',
    textOverflow: 'ellipsis',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    maxWidth: 160,
  },
};
