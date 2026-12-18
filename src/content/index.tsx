import React from 'react';
import { createRoot } from 'react-dom/client';
import shadowStyles from './shadow.css?inline';
import { FloatingOverlay } from './FloatingOverlay';

const HOST_ID = 'floatnote-shadow-host';

function mountFloatNoteContentScript(): void {
  if (!document.body && !document.documentElement) return;
  if (document.getElementById(HOST_ID)) {
    return;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute('data-floatnote-host', 'true');
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '2147483647';

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = shadowStyles;
  shadowRoot.appendChild(styleEl);

  const appRoot = document.createElement('div');
  shadowRoot.appendChild(appRoot);

  (document.body ?? document.documentElement).appendChild(host);

  const root = createRoot(appRoot);
  root.render(
    <React.StrictMode>
      <FloatingOverlay />
    </React.StrictMode>,
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountFloatNoteContentScript, { once: true });
} else {
  mountFloatNoteContentScript();
}
