import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import {
  DEFAULT_PANEL_HEIGHT,
  DEFAULT_PANEL_WIDTH,
  LAUNCHER_SIZE_PX,
  MIN_PANEL_HEIGHT,
  MIN_PANEL_WIDTH,
} from '../shared/constants/defaults';
import { storageClient } from '../shared/storage/client';
import {
  getPreferences,
  resolveEffectiveDarkMode,
  subscribeStorageChanges,
} from '../shared/storage/preferences';
import type { BackgroundToTabEvent } from '../shared/types/messages';
import {
  clampNumber,
  clampPanelBounds,
  encodeLauncherPosition,
  hasExceededDragThreshold,
  isDomainExcluded,
  resolveLauncherCoords,
} from '../shared/utils/viewport';
import { useFloatNoteStore } from '../store/useFloatNoteStore';
import { FloatNoteLogo } from '../components/brand/FloatNoteLogo';
import { DashboardShell } from '../components/layout/DashboardShell';

type PanelVisibility = 'closed' | 'open' | 'minimized';

export const FloatingOverlay: React.FC = () => {
  const preferences = useFloatNoteStore((s) => s.preferences);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);
  const hydrate = useFloatNoteStore((s) => s.hydrate);
  const createNote = useFloatNoteStore((s) => s.createNote);
  const setActiveTab = useFloatNoteStore((s) => s.setActiveTab);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const setCaptureModal = useFloatNoteStore((s) => s.setCaptureModal);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [panelState, setPanelState] = useState<PanelVisibility>('closed');
  const [isExpanded, setIsExpanded] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [pageContext, setPageContext] = useState(() => ({
    url: window.location.href,
    title: document.title,
  }));
  const [launcherCoords, setLauncherCoords] = useState(() =>
    resolveLauncherCoords(preferences.floatingIconPosition, {
      width: window.innerWidth,
      height: window.innerHeight,
    }),
  );
  const [panelBounds, setPanelBounds] = useState(() =>
    clampPanelBounds(preferences.panelPosition, preferences.defaultPanelSize, {
      width: window.innerWidth,
      height: window.innerHeight,
    }),
  );
  const [passiveToast, setPassiveToast] = useState<{
    text: string;
    itemId?: string;
    kind: 'note' | 'recall';
  } | null>(null);

  const draggingLauncherRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const draggingPanelRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizingPanelRef = useRef<{
    edge: 'se' | 'sw' | 'e' | 's' | 'w';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Load lightweight preferences first without eagerly mounting TipTap/DB
  useEffect(() => {
    let active = true;
    void getPreferences().then((prefs) => {
      if (!active) return;
      useFloatNoteStore.setState({ preferences: prefs });
      setLauncherCoords(
        resolveLauncherCoords(prefs.floatingIconPosition, {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      );
      setPanelBounds(
        clampPanelBounds(prefs.panelPosition, prefs.defaultPanelSize, {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      );
      setPrefsLoaded(true);
    });

    const unsub = subscribeStorageChanges({
      onPreferencesChanged: (nextPrefs) => {
        useFloatNoteStore.setState({ preferences: nextPrefs });
        setLauncherCoords(
          resolveLauncherCoords(nextPrefs.floatingIconPosition, {
            width: window.innerWidth,
            height: window.innerHeight,
          }),
        );
      },
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Track viewport resizing & SPA URL/title updates
  useEffect(() => {
    const onResize = () => {
      const vp = { width: window.innerWidth, height: window.innerHeight };
      setViewport(vp);
      const currentPrefs = useFloatNoteStore.getState().preferences;
      setLauncherCoords(resolveLauncherCoords(currentPrefs.floatingIconPosition, vp));
      setPanelBounds((prev) =>
        clampPanelBounds({ x: prev.x, y: prev.y }, { width: prev.width, height: prev.height }, vp),
      );
    };

    const syncPageContext = () => {
      setPageContext({ url: window.location.href, title: document.title });
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('popstate', syncPageContext);
    window.addEventListener('hashchange', syncPageContext);

    const titleEl = document.querySelector('title');
    const titleObserver = titleEl ? new MutationObserver(syncPageContext) : null;
    if (titleEl && titleObserver) {
      titleObserver.observe(titleEl, { childList: true, subtree: true, characterData: true });
    }

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('popstate', syncPageContext);
      window.removeEventListener('hashchange', syncPageContext);
      titleObserver?.disconnect();
    };
  }, []);

  const ensureHydratedAndOpen = useCallback(async () => {
    setPanelState('open');
    if (!useFloatNoteStore.getState().initialized) {
      await hydrate();
    }
  }, [hydrate]);

  // Listen to background service worker messages (commands, context menu capture toasts)
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;

    const onMessage = (message: BackgroundToTabEvent) => {
      if (!message || typeof message !== 'object') return;
      if (message.type === 'TOGGLE_PANEL') {
        setPageContext({ url: window.location.href, title: document.title });
        setPanelState((prev) => {
          const next = prev === 'open' ? 'closed' : 'open';
          if (next === 'open' && !useFloatNoteStore.getState().initialized) {
            void hydrate();
          }
          return next;
        });
      } else if (message.type === 'OPEN_NEW_NOTE') {
        void ensureHydratedAndOpen().then(() => createNote());
      } else if (message.type === 'CAPTURE_SELECTION_TRIGGER') {
        const selected = window.getSelection()?.toString().trim() ?? '';
        void ensureHydratedAndOpen().then(() => {
          setCaptureModal({
            mode: 'text',
            initialText: selected,
            sourceUrl: window.location.href,
            sourceTitle: document.title,
          });
        });
      } else if (message.type === 'SHOW_CAPTURE_TOAST') {
        if (panelState === 'open') {
          showToast(message.message, 'success', message.itemId);
        } else {
          setPassiveToast({
            text: message.message,
            itemId: message.itemId,
            kind: message.kind,
          });
          window.setTimeout(() => setPassiveToast(null), 4000);
        }
      }
    };

    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, [ensureHydratedAndOpen, hydrate, createNote, setCaptureModal, panelState, showToast]);

  // Launcher drag pointer handlers
  const handleLauncherPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingLauncherRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: launcherCoords.x,
      origY: launcherCoords.y,
      moved: false,
    };
  };

  const handleLauncherPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingLauncherRef.current;
    if (!drag) return;
    if (!drag.moved && hasExceededDragThreshold(drag.startX, drag.startY, e.clientX, e.clientY)) {
      drag.moved = true;
    }
    if (drag.moved) {
      const padding = 8;
      const nextX = clampNumber(
        drag.origX + (e.clientX - drag.startX),
        padding,
        Math.max(padding, viewport.width - LAUNCHER_SIZE_PX - padding),
      );
      const nextY = clampNumber(
        drag.origY + (e.clientY - drag.startY),
        padding,
        Math.max(padding, viewport.height - LAUNCHER_SIZE_PX - padding),
      );
      setLauncherCoords({ x: nextX, y: nextY });
    }
  };

  const handleLauncherPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingLauncherRef.current;
    if (!drag) return;
    draggingLauncherRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag.moved) {
      const encoded = encodeLauncherPosition(launcherCoords.x, launcherCoords.y, viewport);
      void updatePreferences({ floatingIconPosition: encoded });
    } else {
      setPageContext({ url: window.location.href, title: document.title });
      if (panelState === 'open') {
        setPanelState('closed');
      } else {
        void ensureHydratedAndOpen();
      }
    }
  };

  // Panel drag & resize global listeners
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (draggingPanelRef.current) {
        const d = draggingPanelRef.current;
        setPanelBounds((prev) =>
          clampPanelBounds(
            {
              x: d.origX + (e.clientX - d.startX),
              y: d.origY + (e.clientY - d.startY),
            },
            { width: prev.width, height: prev.height },
            viewport,
          ),
        );
      } else if (resizingPanelRef.current) {
        const r = resizingPanelRef.current;
        const dx = e.clientX - r.startX;
        const dy = e.clientY - r.startY;
        let nextX = r.origX;
        let nextW = r.origW;
        let nextH = r.origH;

        if (r.edge === 'se' || r.edge === 'e') {
          nextW = clampNumber(r.origW + dx, MIN_PANEL_WIDTH, viewport.width - r.origX - 12);
        }
        if (r.edge === 'sw' || r.edge === 'w') {
          const maxLeftDelta = r.origW - MIN_PANEL_WIDTH;
          const clampedDx = clampNumber(dx, -(r.origX - 12), maxLeftDelta);
          nextX = r.origX + clampedDx;
          nextW = r.origW - clampedDx;
        }
        if (r.edge === 'se' || r.edge === 'sw' || r.edge === 's') {
          nextH = clampNumber(r.origH + dy, MIN_PANEL_HEIGHT, viewport.height - r.origY - 12);
        }

        setPanelBounds({ x: nextX, y: r.origY, width: nextW, height: nextH });
      }
    };

    const onPointerUp = () => {
      if (draggingPanelRef.current) {
        draggingPanelRef.current = null;
        setPanelBounds((latest) => {
          void updatePreferences({ panelPosition: { x: latest.x, y: latest.y } });
          return latest;
        });
      }
      if (resizingPanelRef.current) {
        resizingPanelRef.current = null;
        setPanelBounds((latest) => {
          void updatePreferences({
            panelPosition: { x: latest.x, y: latest.y },
            defaultPanelSize: {
              width: Math.round(latest.width || DEFAULT_PANEL_WIDTH),
              height: Math.round(latest.height || DEFAULT_PANEL_HEIGHT),
            },
          });
          return latest;
        });
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [viewport, updatePreferences]);

  if (!prefsLoaded) return null;

  const isExcluded = isDomainExcluded(window.location.hostname, preferences.excludedDomains);
  const showLauncher = preferences.floatingIconVisible && !isExcluded;

  if (!showLauncher && panelState === 'closed' && !passiveToast) {
    return null;
  }

  const isDark = resolveEffectiveDarkMode(preferences.theme);

  return (
    <div
      className={`fn-theme-root fn-shadow-container ${isDark ? 'dark' : ''}`}
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 2147483647,
      }}
    >
      {/* Floating Launcher Icon */}
      {showLauncher && (
        <button
          type="button"
          onPointerDown={handleLauncherPointerDown}
          onPointerMove={handleLauncherPointerMove}
          onPointerUp={handleLauncherPointerUp}
          aria-label="Open FloatNote floating memory"
          title="FloatNote (Alt+Shift+N)"
          style={{
            position: 'fixed',
            left: `${launcherCoords.x}px`,
            top: `${launcherCoords.y}px`,
            width: `${LAUNCHER_SIZE_PX}px`,
            height: `${LAUNCHER_SIZE_PX}px`,
            pointerEvents: 'auto',
          }}
          className="group flex items-center justify-center rounded-full border border-fn-border bg-[#18181B] shadow-fn-launcher transition-transform duration-150 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-fn-accent cursor-grab active:cursor-grabbing"
        >
          <FloatNoteLogo size={30} />
        </button>
      )}

      {/* Minimized Pill */}
      {panelState === 'minimized' && (
        <div
          style={{
            position: 'fixed',
            right: '24px',
            bottom: '80px',
            pointerEvents: 'auto',
          }}
          className="flex items-center gap-2 rounded-full border border-fn-border bg-fn-bg px-3 py-1.5 text-xs font-medium text-fn-text shadow-fn-panel"
        >
          <FloatNoteLogo size={18} />
          <span>FloatNote</span>
          <button
            type="button"
            onClick={() => setPanelState('open')}
            aria-label="Restore FloatNote panel"
            className="rounded-full p-1 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPanelState('closed')}
            aria-label="Close minimized panel"
            className="rounded-full p-1 text-fn-textSecondary hover:bg-red-500/10 hover:text-fn-danger"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Passive Context-Menu Capture Toast */}
      {passiveToast && panelState !== 'open' && (
        <div
          role="status"
          style={{
            position: 'fixed',
            right: '24px',
            bottom: '82px',
            pointerEvents: 'auto',
          }}
          className="flex items-center gap-3 rounded-xl border border-fn-border bg-[#18181B] px-3.5 py-2 text-xs text-[#FAFAFA] shadow-fn-panel"
        >
          <FloatNoteLogo size={18} />
          <span>{passiveToast.text}</span>
          {passiveToast.itemId && (
            <button
              type="button"
              onClick={() => {
                const targetId = passiveToast.itemId;
                const kind = passiveToast.kind;
                setPassiveToast(null);
                void ensureHydratedAndOpen().then(() => {
                  setActiveTab(kind === 'note' ? 'notes' : 'recall');
                  if (targetId) setSelectedItemId(targetId);
                });
              }}
              className="font-semibold text-[#FACC15] hover:underline"
            >
              Open
            </button>
          )}
        </div>
      )}

      {/* Main Floating Dashboard Panel */}
      {panelState === 'open' && (
        <div
          role="dialog"
          aria-label="FloatNote Dashboard"
          style={
            isExpanded
              ? {
                  position: 'fixed',
                  inset: '16px',
                  pointerEvents: 'auto',
                }
              : {
                  position: 'fixed',
                  left: `${panelBounds.x}px`,
                  top: `${panelBounds.y}px`,
                  width: `${panelBounds.width}px`,
                  height: `${panelBounds.height}px`,
                  pointerEvents: 'auto',
                }
          }
          className="relative flex flex-col overflow-hidden rounded-2xl border border-fn-border bg-fn-bg shadow-fn-panel"
        >
          <DashboardShell
            mode="floating"
            pageContext={pageContext}
            getSelectedPageText={() => window.getSelection()?.toString() ?? ''}
            isExpanded={isExpanded}
            onToggleExpand={() => setIsExpanded((v) => !v)}
            onMinimize={() => {
              setIsExpanded(false);
              setPanelState('minimized');
            }}
            onClose={() => {
              setIsExpanded(false);
              setPanelState('closed');
            }}
            onOpenWorkspaceTab={() => void storageClient.openWorkspace()}
            onDragHeaderPointerDown={(e) => {
              if (isExpanded || e.button !== 0) return;
              draggingPanelRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: panelBounds.x,
                origY: panelBounds.y,
              };
            }}
          />

          {/* Resize Handles (when not expanded) */}
          {!isExpanded && (
            <>
              <div
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  resizingPanelRef.current = {
                    edge: 'e',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panelBounds.x,
                    origY: panelBounds.y,
                    origW: panelBounds.width,
                    origH: panelBounds.height,
                  };
                }}
                className="absolute right-0 top-10 bottom-4 w-1.5 cursor-ew-resize"
              />
              <div
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  resizingPanelRef.current = {
                    edge: 'w',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panelBounds.x,
                    origY: panelBounds.y,
                    origW: panelBounds.width,
                    origH: panelBounds.height,
                  };
                }}
                className="absolute left-0 top-10 bottom-4 w-1.5 cursor-ew-resize"
              />
              <div
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  resizingPanelRef.current = {
                    edge: 's',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panelBounds.x,
                    origY: panelBounds.y,
                    origW: panelBounds.width,
                    origH: panelBounds.height,
                  };
                }}
                className="absolute bottom-0 left-4 right-4 h-1.5 cursor-ns-resize"
              />
              <div
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  resizingPanelRef.current = {
                    edge: 'se',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panelBounds.x,
                    origY: panelBounds.y,
                    origW: panelBounds.width,
                    origH: panelBounds.height,
                  };
                }}
                className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize"
              />
              <div
                aria-hidden="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  resizingPanelRef.current = {
                    edge: 'sw',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panelBounds.x,
                    origY: panelBounds.y,
                    origW: panelBounds.width,
                    origH: panelBounds.height,
                  };
                }}
                className="absolute bottom-0 left-0 h-3.5 w-3.5 cursor-nesw-resize"
              />
            </>
          )}
        </div>
      )}
    </div>
  );
};
