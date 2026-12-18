import React, { useCallback, useEffect, useRef } from 'react';
import {
  Bookmark,
  FilePlus2,
  FileText,
  Home,
  Maximize2,
  Minimize2,
  Minus,
  Search,
  Settings,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import { resolveEffectiveDarkMode } from '../../shared/storage/preferences';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { FloatNoteLogo } from '../brand/FloatNoteLogo';
import { HomeDashboard } from '../home/HomeDashboard';
import { type PageContextInfo } from '../notes/NoteEditorView';
import { NotesView } from '../notes/NotesView';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import { CaptureModal } from '../recall/CaptureModal';
import { RecallLibraryView } from '../recall/RecallLibraryView';
import { GlobalSearchView } from '../search/GlobalSearchView';
import { SettingsView } from '../settings/SettingsView';

interface DashboardShellProps {
  mode: 'floating' | 'popup' | 'workspace';
  pageContext?: PageContextInfo;
  getSelectedPageText?: () => string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onMinimize?: () => void;
  onClose?: () => void;
  onDragHeaderPointerDown?: (e: React.PointerEvent) => void;
  onOpenWorkspaceTab?: () => void;
  restrictedBanner?: string | null;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  mode,
  pageContext,
  getSelectedPageText,
  isExpanded = false,
  onToggleExpand,
  onMinimize,
  onClose,
  onDragHeaderPointerDown,
  onOpenWorkspaceTab,
  restrictedBanner,
}) => {
  const initialized = useFloatNoteStore((s) => s.initialized);
  const loading = useFloatNoteStore((s) => s.loading);
  const errorMessage = useFloatNoteStore((s) => s.errorMessage);
  const activeTab = useFloatNoteStore((s) => s.activeTab);
  const preferences = useFloatNoteStore((s) => s.preferences);
  const toast = useFloatNoteStore((s) => s.toast);
  const captureModal = useFloatNoteStore((s) => s.captureModal);

  const hydrate = useFloatNoteStore((s) => s.hydrate);
  const setActiveTab = useFloatNoteStore((s) => s.setActiveTab);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const createNote = useFloatNoteStore((s) => s.createNote);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);
  const clearError = useFloatNoteStore((s) => s.clearError);
  const dismissToast = useFloatNoteStore((s) => s.dismissToast);
  const setCaptureModal = useFloatNoteStore((s) => s.setCaptureModal);

  const flushHandlerRef = useRef<(() => Promise<void>) | null>(null);
  const [replayOnboarding, setReplayOnboarding] = React.useState(false);

  const registerFlushHandler = useCallback((fn: () => Promise<void>) => {
    flushHandlerRef.current = fn;
  }, []);

  const flushPendingEdits = useCallback(async () => {
    if (flushHandlerRef.current) {
      await flushHandlerRef.current();
    }
  }, []);

  useEffect(() => {
    if (!initialized) {
      void hydrate();
    }
  }, [initialized, hydrate]);

  const isDark = resolveEffectiveDarkMode(preferences.theme);
  const fontScaleClass =
    preferences.fontSize === 'sm'
      ? 'fn-font-sm'
      : preferences.fontSize === 'lg'
        ? 'fn-font-lg'
        : 'fn-font-md';

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setActiveTab('search');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      void createNote();
      return;
    }
    if (e.key === 'Escape') {
      if (captureModal) {
        setCaptureModal(null);
        return;
      }
      if (mode === 'floating' && onClose) {
        void flushPendingEdits().then(onClose);
      }
    }
  };

  const handleTabSwitch = (nextTab: typeof activeTab) => {
    void flushPendingEdits().then(() => {
      setSelectedItemId(null);
      setActiveTab(nextTab);
    });
  };

  const showOnboarding = initialized && (!preferences.onboardingCompleted || replayOnboarding);

  return (
    <div
      onKeyDown={handleKeyDown}
      tabIndex={-1}
      className={`fn-theme-root ${isDark ? 'dark' : ''} ${fontScaleClass} flex h-full w-full flex-col overflow-hidden bg-fn-bg text-fn-text outline-none`}
    >
      {/* Top Header */}
      <header
        onPointerDown={onDragHeaderPointerDown}
        className={`flex items-center justify-between gap-2 border-b border-fn-border bg-fn-bg px-3 py-2 select-none ${
          mode === 'floating' && !isExpanded ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FloatNoteLogo size={22} className="shrink-0" />
          <span className="truncate text-[13px] font-bold tracking-tight">FloatNote</span>
        </div>

        <div className="flex items-center gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => handleTabSwitch('search')}
            title="Search (Ctrl+K)"
            aria-label="Global search"
            className={`rounded-lg p-1.5 transition-colors ${
              activeTab === 'search'
                ? 'bg-fn-accent/20 text-fn-accent'
                : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void flushPendingEdits().then(() => createNote())}
            title="New Note"
            aria-label="Create new note"
            className="rounded-lg p-1.5 text-fn-textSecondary transition-colors hover:bg-fn-bgSecondary hover:text-fn-text"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleTabSwitch('settings')}
            title="Settings"
            aria-label="Open settings"
            className={`rounded-lg p-1.5 transition-colors ${
              activeTab === 'settings'
                ? 'bg-fn-accent/20 text-fn-accent'
                : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
          </button>

          {onOpenWorkspaceTab && mode !== 'workspace' && (
            <button
              type="button"
              onClick={onOpenWorkspaceTab}
              title="Open dedicated full-page workspace"
              aria-label="Open full-page workspace"
              className="rounded-lg p-1.5 text-fn-textSecondary transition-colors hover:bg-fn-bgSecondary hover:text-fn-text"
            >
              <SquareArrowOutUpRight className="h-3.5 w-3.5" />
            </button>
          )}

          {mode === 'floating' && onMinimize && (
            <button
              type="button"
              onClick={() => void flushPendingEdits().then(onMinimize)}
              title="Minimize panel"
              aria-label="Minimize panel"
              className="rounded-lg p-1.5 text-fn-textSecondary transition-colors hover:bg-fn-bgSecondary hover:text-fn-text"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          )}

          {mode === 'floating' && onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={isExpanded ? 'Restore panel size' : 'Expand full screen in tab'}
              aria-label={isExpanded ? 'Restore panel size' : 'Expand panel'}
              className="rounded-lg p-1.5 text-fn-textSecondary transition-colors hover:bg-fn-bgSecondary hover:text-fn-text"
            >
              {isExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {mode === 'floating' && onClose && (
            <button
              type="button"
              onClick={() => void flushPendingEdits().then(onClose)}
              title="Close panel (Esc)"
              aria-label="Close panel"
              className="rounded-lg p-1.5 text-fn-textSecondary transition-colors hover:bg-red-500/10 hover:text-fn-danger"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Restricted Webpage Notice (Toolbar Fallback) */}
      {restrictedBanner && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-fn-text">
          {restrictedBanner}
        </div>
      )}

      {/* Global Error Banner */}
      {errorMessage && (
        <div
          className="flex items-center justify-between gap-2 border-b border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-fn-danger"
          role="alert"
        >
          <span className="truncate">{errorMessage}</span>
          <button type="button" onClick={clearError} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Body */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        {loading && !initialized ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-fn-textSecondary">
            <FloatNoteLogo size={32} className="animate-pulse" />
            <span>Loading your personal memory…</span>
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeDashboard pageContext={pageContext} getSelectedPageText={getSelectedPageText} />
            )}
            {activeTab === 'notes' && (
              <NotesView
                pageContext={pageContext}
                splitLayout={mode === 'workspace' || isExpanded}
                registerFlushHandler={registerFlushHandler}
              />
            )}
            {activeTab === 'recall' && (
              <RecallLibraryView
                pageContext={pageContext}
                splitLayout={mode === 'workspace' || isExpanded}
              />
            )}
            {activeTab === 'search' && <GlobalSearchView />}
            {activeTab === 'settings' && (
              <SettingsView onReplayOnboarding={() => setReplayOnboarding(true)} />
            )}
          </>
        )}

        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            className="absolute bottom-3 left-3 right-3 z-40 flex items-center justify-between gap-2 rounded-xl border border-fn-border bg-[#18181B] px-3 py-2 text-xs text-[#FAFAFA] shadow-fn-panel"
          >
            <span className="truncate">{toast.text}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionItemId && (
                <button
                  type="button"
                  onClick={() => {
                    const item = useFloatNoteStore
                      .getState()
                      .items.find((i) => i.id === toast.actionItemId);
                    if (item) {
                      setActiveTab(item.kind === 'note' ? 'notes' : 'recall');
                      setSelectedItemId(item.id);
                    }
                    dismissToast();
                  }}
                  className="font-semibold text-[#FACC15] hover:underline"
                >
                  View
                </button>
              )}
              <button type="button" onClick={dismissToast} aria-label="Dismiss notification">
                <X className="h-3.5 w-3.5 opacity-75 hover:opacity-100" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="FloatNote navigation"
        className="grid grid-cols-4 border-t border-fn-border bg-fn-bg px-1 py-1"
      >
        {(
          [
            ['home', 'Home', Home],
            ['notes', 'Notes', FileText],
            ['recall', 'Recall', Bookmark],
            ['settings', 'Settings', Settings],
          ] as const
        ).map(([id, label, Icon]) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleTabSwitch(id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'text-fn-accent'
                  : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {captureModal && <CaptureModal />}
      <OnboardingModal
        open={showOnboarding}
        onComplete={() => {
          setReplayOnboarding(false);
          if (!preferences.onboardingCompleted) {
            void updatePreferences({ onboardingCompleted: true });
          }
        }}
      />
    </div>
  );
};
