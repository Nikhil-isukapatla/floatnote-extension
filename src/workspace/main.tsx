import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/app.css';
import { WorkspaceApp } from './WorkspaceApp';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <WorkspaceApp />
    </React.StrictMode>,
  );
}
