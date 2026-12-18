import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, PanelRightOpen, SquareArrowOutUpRight } from 'lucide-react';
import { storageClient } from '../shared/storage/client';
import { resolveEffectiveDarkMode } from '../shared/storage/preferences';
import { extractDomain } from '../shared/utils/sanitize';
import { isDomainExcluded, isRestrictedBrowserUrl } from '../shared/utils/viewport';
import { useFloatNoteStore } from '../store/useFloatNoteStore';
import { DashboardShell } from '../components/layout/DashboardShell';
import type { PageContextInfo } from '../components/notes/NoteEditorView';

export const PopupApp: React.FC = () => {
  const preferences = useFloatNoteStore((s) => s.preferences);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const [activeTabId, setActiveTabId] = useState<number | undefined>();
  const [pageContext, setPageContext] = useState<PageContextInfo | undefined>();
  const [restricted, setRestricted] = useState(false);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab) return;
      setActiveTabId(tab.id);
      if (tab.url) {
        setRestricted(isRestrictedBrowserUrl(tab.url));
        setPageContext({ url: tab.url, title: tab.title || tab.url });
      } else {
        setRestricted(true);
      }
    });
  }, []);

  const currentDomain = pageContext?.url ? extractDomain(pageContext.url) : '';
  const isExcluded = currentDomain
    ? isDomainExcluded(currentDomain, preferences.excludedDomains)
    : false;
  const isDark = resolveEffectiveDarkMode(preferences.theme);

  const toggleFloatingOnTab = async () => {
    if (!activeTabId) return;
    try {
      await chrome.tabs.sendMessage(activeTabId, { type: 'TOGGLE_PANEL' });
      window.close();
    } catch {
      showToast(
        'Floating overlay is unavailable on this tab; use this popup or Workspace.',
        'info',
      );
    }
  };

  const toggleSiteExclusion = () => {
    if (!currentDomain) return;
    const next = isExcluded
      ? preferences.excludedDomains.filter((d) => d !== currentDomain)
      : [...preferences.excludedDomains, currentDomain];
    void updatePreferences({ excludedDomains: next });
  };

  return (
    <div
      className={`fn-theme-root ${isDark ? 'dark' : ''} flex h-[580px] w-[400px] flex-col overflow-hidden bg-fn-bg text-fn-text`}
    >
      {/* Quick Tab Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-fn-border bg-fn-bgSecondary px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {!restricted && activeTabId ? (
            <button
              type="button"
              onClick={() => void toggleFloatingOnTab()}
              className="inline-flex items-center gap-1 rounded-md bg-fn-accent px-2 py-1 font-semibold text-[#18181B] hover:bg-fn-accentHover"
            >
              <PanelRightOpen className="h-3 w-3" />
              <span>Float on Tab</span>
            </button>
          ) : (
            <span className="truncate font-medium text-fn-textSecondary">
              Restricted page — Toolbar Fallback active
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!restricted && currentDomain && (
            <button
              type="button"
              onClick={toggleSiteExclusion}
              title={
                isExcluded
                  ? `Show launcher on ${currentDomain}`
                  : `Hide launcher on ${currentDomain}`
              }
              className="inline-flex items-center gap-1 rounded-md border border-fn-border bg-fn-bg px-2 py-1 text-[10px] font-medium hover:border-fn-accent"
            >
              {isExcluded ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              <span>{isExcluded ? 'Show Site' : 'Hide Site'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void storageClient.openWorkspace()}
            title="Open Full-Page Workspace"
            className="inline-flex items-center gap-1 rounded-md border border-fn-border bg-fn-bg px-2 py-1 text-[10px] font-medium hover:border-fn-accent"
          >
            <SquareArrowOutUpRight className="h-3 w-3" />
            <span>Workspace</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <DashboardShell
          mode="popup"
          pageContext={restricted ? undefined : pageContext}
          onOpenWorkspaceTab={() => void storageClient.openWorkspace()}
          restrictedBanner={
            restricted
              ? 'Chrome restricts content scripts on chrome:// and Chrome Web Store pages. All Notes, Recall, and Search work right here.'
              : null
          }
        />
      </div>
    </div>
  );
};
