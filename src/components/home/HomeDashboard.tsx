import React, { useMemo } from 'react';
import {
  Bookmark,
  Camera,
  FilePlus2,
  FileText,
  Globe,
  Link2,
  Pin,
  Quote,
  Search,
  Sparkles,
} from 'lucide-react';
import { storageClient } from '../../shared/storage/client';
import { formatRelativeDate, truncateText } from '../../shared/utils/format';
import { matchOnThisPage } from '../../shared/utils/search';
import { isSafeUrl } from '../../shared/utils/sanitize';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import type { PageContextInfo } from '../notes/NoteEditorView';

interface HomeDashboardProps {
  pageContext?: PageContextInfo;
  getSelectedPageText?: () => string;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  pageContext,
  getSelectedPageText,
}) => {
  const items = useFloatNoteStore((s) => s.items);
  const setActiveTab = useFloatNoteStore((s) => s.setActiveTab);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const setSearchQuery = useFloatNoteStore((s) => s.setSearchQuery);
  const createNote = useFloatNoteStore((s) => s.createNote);
  const setCaptureModal = useFloatNoteStore((s) => s.setCaptureModal);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const activeItems = useMemo(
    () => items.filter((i) => i.deletedAt === null && !i.isArchived),
    [items],
  );

  const onThisPage = useMemo(() => {
    if (!pageContext?.url || !isSafeUrl(pageContext.url, false)) {
      return { exactMatches: [], domainMatches: [], currentDomain: '' };
    }
    return matchOnThisPage(activeItems, pageContext.url);
  }, [activeItems, pageContext?.url]);

  const pinnedItems = useMemo(
    () => activeItems.filter((i) => i.isPinned).slice(0, 4),
    [activeItems],
  );

  const recentNotes = useMemo(
    () =>
      activeItems
        .filter((i) => i.kind === 'note')
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 4),
    [activeItems],
  );

  const recentRecall = useMemo(
    () =>
      activeItems
        .filter((i) => i.kind === 'recall')
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 4),
    [activeItems],
  );

  const handleCaptureText = () => {
    const selected = getSelectedPageText?.().trim() || '';
    setCaptureModal({
      mode: 'text',
      initialText: selected,
      sourceUrl: pageContext?.url,
      sourceTitle: pageContext?.title,
    });
  };

  const handleSavePage = () => {
    setCaptureModal({
      mode: 'link',
      sourceUrl: pageContext?.url,
      sourceTitle: pageContext?.title,
    });
  };

  const handleScreenshot = async () => {
    try {
      const dataUrl = await storageClient.captureVisibleTab();
      setCaptureModal({
        mode: 'screenshot',
        initialImageDataUrl: dataUrl,
        sourceUrl: pageContext?.url,
        sourceTitle: pageContext?.title,
      });
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Screenshot capture blocked. Try from the toolbar icon or enable optional site access in Settings.',
        'error',
      );
    }
  };

  const openItem = (id: string, kind: 'note' | 'recall') => {
    setActiveTab(kind === 'note' ? 'notes' : 'recall');
    setSelectedItemId(id);
  };

  const hasOnThisPage = onThisPage.exactMatches.length > 0 || onThisPage.domainMatches.length > 0;

  return (
    <div className="h-full overflow-y-auto fn-scrollbar bg-fn-bg p-3.5 space-y-4 text-fn-text">
      {/* Global Search Trigger */}
      <button
        type="button"
        onClick={() => {
          setSearchQuery('');
          setActiveTab('search');
        }}
        className="flex w-full items-center gap-2 rounded-xl border border-fn-border bg-fn-bgSecondary px-3 py-2 text-left text-xs text-fn-textSecondary transition-colors hover:border-fn-accent"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="flex-1 truncate">Search notes, links, snippets, domains, tags…</span>
        <kbd className="rounded border border-fn-border bg-fn-bg px-1.5 py-0.5 font-mono text-[10px]">
          Ctrl+K
        </kbd>
      </button>

      {/* 4 Quick Capture Actions */}
      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
          Quick Actions
        </h3>
        <div className="grid grid-cols-4 gap-1.5">
          <QuickActionBtn
            icon={<FilePlus2 className="h-4 w-4 text-fn-accent" />}
            label="New Note"
            onClick={() => void createNote()}
          />
          <QuickActionBtn
            icon={<Quote className="h-4 w-4 text-fn-accent" />}
            label="Capture Text"
            onClick={handleCaptureText}
          />
          <QuickActionBtn
            icon={<Link2 className="h-4 w-4 text-fn-accent" />}
            label="Save Page"
            onClick={handleSavePage}
          />
          <QuickActionBtn
            icon={<Camera className="h-4 w-4 text-fn-accent" />}
            label="Screenshot"
            onClick={() => void handleScreenshot()}
          />
        </div>
      </div>

      {/* On This Page (Shown ONLY when relevant items exist) */}
      {hasOnThisPage && (
        <section className="rounded-xl border border-fn-accent/40 bg-fn-accent/10 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-fn-accent" />
              <h3 className="text-xs font-semibold text-fn-text">On This Page</h3>
            </div>
            <span className="text-[10px] font-medium text-fn-textSecondary">
              {onThisPage.currentDomain}
            </span>
          </div>

          {onThisPage.exactMatches.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-fn-textSecondary">
                Saved from this exact URL
              </p>
              {onThisPage.exactMatches.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem(item.id, item.kind)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-fn-bg px-2.5 py-1.5 text-left text-xs border border-fn-border hover:border-fn-accent"
                >
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="shrink-0 text-[10px] uppercase text-fn-textSecondary">
                    {item.kind === 'note' ? 'Note' : item.recallType}
                  </span>
                </button>
              ))}
            </div>
          )}

          {onThisPage.domainMatches.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-fn-textSecondary">
                From {onThisPage.currentDomain}
              </p>
              {onThisPage.domainMatches.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem(item.id, item.kind)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-fn-bg px-2.5 py-1.5 text-left text-xs border border-fn-border hover:border-fn-accent"
                >
                  <span className="truncate font-medium">{item.title}</span>
                  <span className="shrink-0 text-[10px] uppercase text-fn-textSecondary">
                    {item.kind === 'note' ? 'Note' : item.recallType}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Pinned */}
      {pinnedItems.length > 0 && (
        <section>
          <div className="mb-1.5 flex items-center gap-1.5">
            <Pin className="h-3.5 w-3.5 text-fn-accent" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
              Pinned
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {pinnedItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openItem(item.id, item.kind)}
                className="rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2 text-left hover:border-fn-accent"
              >
                <p className="truncate text-xs font-semibold">{item.title || 'Untitled'}</p>
                <p className="mt-0.5 truncate text-[10px] text-fn-textSecondary">
                  {formatRelativeDate(item.updatedAt)}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Notes */}
      <section>
        <div className="mb-1.5 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
            Recent Notes
          </h3>
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className="text-[11px] font-medium text-fn-accent hover:underline"
          >
            View all
          </button>
        </div>
        {recentNotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-fn-border p-3 text-center text-xs text-fn-textSecondary">
            No notes yet. Click <strong>New Note</strong> to begin writing.
          </div>
        ) : (
          <div className="space-y-1.5">
            {recentNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => openItem(note.id, 'note')}
                className="flex w-full items-start gap-2.5 rounded-xl border border-fn-border bg-fn-bg p-2.5 text-left hover:bg-fn-bgSecondary/70"
              >
                <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fn-accent" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold">
                      {note.title || 'Untitled Note'}
                    </span>
                    <span className="shrink-0 text-[10px] text-fn-textSecondary">
                      {formatRelativeDate(note.updatedAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-fn-textSecondary">
                    {truncateText(note.contentText || 'Empty note', 85)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recently Captured Recall */}
      <section>
        <div className="mb-1.5 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
            Recently Captured
          </h3>
          <button
            type="button"
            onClick={() => setActiveTab('recall')}
            className="text-[11px] font-medium text-fn-accent hover:underline"
          >
            Open Recall
          </button>
        </div>
        {recentRecall.length === 0 ? (
          <div className="rounded-xl border border-dashed border-fn-border p-3 text-center text-xs text-fn-textSecondary">
            <Sparkles className="mx-auto mb-1 h-4 w-4 text-fn-accent opacity-80" />
            Save highlights, links, code, or screenshots from any webpage.
          </div>
        ) : (
          <div className="space-y-1.5">
            {recentRecall.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openItem(item.id, 'recall')}
                className="flex w-full items-start gap-2.5 rounded-xl border border-fn-border bg-fn-bg p-2.5 text-left hover:bg-fn-bgSecondary/70"
              >
                <Bookmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fn-accent" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold">{item.title}</span>
                    <span className="shrink-0 rounded bg-fn-bgSecondary px-1.5 py-0.5 text-[9px] font-semibold uppercase text-fn-textSecondary">
                      {item.recallType}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-fn-textSecondary">
                    {item.source?.domain || truncateText(item.contentText, 70)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const QuickActionBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-fn-border bg-fn-bgSecondary/70 px-1.5 py-2.5 text-center transition-colors hover:border-fn-accent hover:bg-fn-bgSecondary"
  >
    {icon}
    <span className="text-[10px] font-medium leading-tight text-fn-text">{label}</span>
  </button>
);
