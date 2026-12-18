import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Link2,
  Loader2,
  Pin,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Unlink,
  AlertTriangle,
} from 'lucide-react';
import { AUTO_SAVE_DEBOUNCE_MS } from '../../shared/constants/defaults';
import { CLIENT_ID } from '../../shared/storage/client';
import type { MemoryItem } from '../../shared/types/models';
import { itemToMarkdown, itemToPlainText } from '../../shared/utils/export';
import {
  formatRelativeDate,
  sanitizeFileName,
  triggerFileDownload,
} from '../../shared/utils/format';
import { deriveTitleFromContent, extractDomain, isSafeUrl } from '../../shared/utils/sanitize';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TagInput } from '../common/TagInput';

const LazyTipTapEditor = lazy(() => import('./TipTapEditor'));

export interface PageContextInfo {
  url: string;
  title: string;
}

interface NoteEditorViewProps {
  note: MemoryItem;
  onBack?: () => void;
  pageContext?: PageContextInfo;
  compactToolbar?: boolean;
  registerFlushHandler?: (flushFn: () => Promise<void>) => void;
}

export const NoteEditorView: React.FC<NoteEditorViewProps> = ({
  note,
  onBack,
  pageContext,
  compactToolbar = false,
  registerFlushHandler,
}) => {
  const folders = useFloatNoteStore((s) => s.folders);
  const items = useFloatNoteStore((s) => s.items);
  const drafts = useFloatNoteStore((s) => s.drafts);
  const saveStatus = useFloatNoteStore((s) => s.saveStatus);
  const conflictState = useFloatNoteStore((s) => s.conflictState);

  const updateItem = useFloatNoteStore((s) => s.updateItem);
  const resolveConflict = useFloatNoteStore((s) => s.resolveConflict);
  const togglePin = useFloatNoteStore((s) => s.togglePin);
  const toggleFavorite = useFloatNoteStore((s) => s.toggleFavorite);
  const toggleArchive = useFloatNoteStore((s) => s.toggleArchive);
  const duplicateItem = useFloatNoteStore((s) => s.duplicateItem);
  const softDeleteItem = useFloatNoteStore((s) => s.softDeleteItem);
  const restoreItem = useFloatNoteStore((s) => s.restoreItem);
  const permanentDeleteItem = useFloatNoteStore((s) => s.permanentDeleteItem);
  const linkItems = useFloatNoteStore((s) => s.linkItems);
  const unlinkItems = useFloatNoteStore((s) => s.unlinkItems);
  const saveDraft = useFloatNoteStore((s) => s.saveDraft);
  const deleteDraft = useFloatNoteStore((s) => s.deleteDraft);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const [localTitle, setLocalTitle] = useState(note.title);
  const [localTitleManual, setLocalTitleManual] = useState(note.titleManual);
  const [localHtml, setLocalHtml] = useState(note.contentHtml);
  const [localText, setLocalText] = useState(note.contentText);
  const [localAttachments, setLocalAttachments] = useState<string[]>(note.attachmentIds);
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [confirmPermDelete, setConfirmPermDelete] = useState(false);
  const [dismissedDraftPrompt, setDismissedDraftPrompt] = useState(false);

  const dirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const latestPayloadRef = useRef({
    id: note.id,
    revision: note.revision,
    title: note.title,
    titleManual: note.titleManual,
    contentHtml: note.contentHtml,
    contentText: note.contentText,
    attachmentIds: note.attachmentIds,
  });

  const prevNoteIdRef = useRef<string>(note.id);

  // Sync local state when switching notes or receiving clean external sync
  useEffect(() => {
    const switchedNote = prevNoteIdRef.current !== note.id;
    prevNoteIdRef.current = note.id;

    if (switchedNote) {
      dirtyRef.current = false;
      setDismissedDraftPrompt(false);
    }

    if (switchedNote || !dirtyRef.current) {
      setLocalTitle(note.title);
      setLocalTitleManual(note.titleManual);
      setLocalHtml(note.contentHtml);
      setLocalText(note.contentText);
      setLocalAttachments(note.attachmentIds);
      latestPayloadRef.current = {
        id: note.id,
        revision: note.revision,
        title: note.title,
        titleManual: note.titleManual,
        contentHtml: note.contentHtml,
        contentText: note.contentText,
        attachmentIds: note.attachmentIds,
      };
    }
  }, [
    note.id,
    note.revision,
    note.title,
    note.titleManual,
    note.contentHtml,
    note.contentText,
    note.attachmentIds,
  ]);

  const matchingDraft = useMemo(() => {
    if (dismissedDraftPrompt) return undefined;
    const found = drafts.find((d) => d.itemId === note.id);
    if (!found) return undefined;
    if (found.contentHtml !== note.contentHtml && found.updatedAt >= note.updatedAt) {
      return found;
    }
    return undefined;
  }, [drafts, note.id, note.contentHtml, note.updatedAt, dismissedDraftPrompt]);

  const flushSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!dirtyRef.current) return;
    const payload = latestPayloadRef.current;
    dirtyRef.current = false;
    await updateItem(payload.id, payload.revision, {
      title: payload.title,
      titleManual: payload.titleManual,
      contentHtml: payload.contentHtml,
      contentText: payload.contentText,
      attachmentIds: payload.attachmentIds,
    });
  }, [updateItem]);

  useEffect(() => {
    registerFlushHandler?.(flushSave);
  }, [registerFlushHandler, flushSave]);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (dirtyRef.current) {
        void flushSave();
      }
    };
    window.addEventListener('pagehide', onBeforeUnload);
    return () => {
      window.removeEventListener('pagehide', onBeforeUnload);
      if (dirtyRef.current) {
        void flushSave();
      }
    };
  }, [flushSave]);

  const scheduleSave = useCallback(
    (next: {
      title: string;
      titleManual: boolean;
      contentHtml: string;
      contentText: string;
      attachmentIds: string[];
    }) => {
      dirtyRef.current = true;
      latestPayloadRef.current = {
        ...latestPayloadRef.current,
        ...next,
      };
      useFloatNoteStore.getState().setSaveStatus('saving');

      void saveDraft({
        itemId: note.id,
        title: next.title,
        titleManual: next.titleManual,
        contentHtml: next.contentHtml,
        contentText: next.contentText,
        baseRevision: latestPayloadRef.current.revision,
        tabSessionId: CLIENT_ID,
        updatedAt: Date.now(),
      });

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushSave();
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [flushSave, note.id, saveDraft],
  );

  const handleContentChange = (html: string, plainText: string) => {
    const derivedTitle = localTitleManual
      ? localTitle
      : deriveTitleFromContent(plainText, 'Untitled Note');
    setLocalHtml(html);
    setLocalText(plainText);
    if (!localTitleManual) {
      setLocalTitle(derivedTitle);
    }
    scheduleSave({
      title: derivedTitle,
      titleManual: localTitleManual,
      contentHtml: html,
      contentText: plainText,
      attachmentIds: localAttachments,
    });
  };

  const handleTitleChange = (value: string) => {
    const manual = value.trim().length > 0;
    setLocalTitle(value);
    setLocalTitleManual(manual);
    scheduleSave({
      title: value,
      titleManual: manual,
      contentHtml: localHtml,
      contentText: localText,
      attachmentIds: localAttachments,
    });
  };

  const insertPageLinkIntoNote = () => {
    if (!pageContext?.url || !isSafeUrl(pageContext.url, false)) return;
    const escapedTitle = (pageContext.title || pageContext.url)
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const linkSnippet = `<p>Source: <a href="${pageContext.url}">${escapedTitle}</a></p>`;
    const nextHtml = `${localHtml}${linkSnippet}`;
    const nextText =
      `${localText}\nSource: ${pageContext.title || pageContext.url} (${pageContext.url})`.trim();
    handleContentChange(nextHtml, nextText);
    if (!note.source) {
      void updateItem(note.id, latestPayloadRef.current.revision, {
        source: {
          url: pageContext.url,
          title: pageContext.title || pageContext.url,
          domain: extractDomain(pageContext.url),
          capturedAt: Date.now(),
        },
      });
    }
    showToast('Attached current webpage link', 'success');
  };

  const linkedItems = useMemo(
    () => items.filter((it) => note.linkedItemIds.includes(it.id) && it.deletedAt === null),
    [items, note.linkedItemIds],
  );

  const linkableRecallItems = useMemo(
    () =>
      items.filter(
        (it) =>
          it.kind === 'recall' && it.deletedAt === null && !note.linkedItemIds.includes(it.id),
      ),
    [items, note.linkedItemIds],
  );

  const folderName = folders.find((f) => f.id === note.folderId)?.name;
  const isTrashed = note.deletedAt !== null;

  return (
    <div className="flex h-full flex-col bg-fn-bg text-fn-text">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-fn-border px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                void flushSave().then(onBack);
              }}
              aria-label="Back to notes list"
              className="rounded-lg p-1 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-fn-textSecondary">
            {saveStatus === 'saving' && (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-fn-accent" />
                <span>Saving…</span>
              </>
            )}
            {saveStatus === 'saved' && (
              <>
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                <span>Saved</span>
              </>
            )}
            {saveStatus === 'conflict' && (
              <span className="text-amber-600 dark:text-amber-400 font-semibold">Conflict</span>
            )}
            {saveStatus === 'error' && (
              <span className="text-fn-danger font-semibold">Save failed</span>
            )}
            {saveStatus === 'idle' && <span>Edited {formatRelativeDate(note.updatedAt)}</span>}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          {!isTrashed ? (
            <>
              <button
                type="button"
                onClick={() => void togglePin(note.id)}
                title={note.isPinned ? 'Unpin note' : 'Pin note'}
                aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                className={`rounded-lg p-1.5 ${
                  note.isPinned
                    ? 'bg-fn-accent/20 text-fn-accent'
                    : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleFavorite(note.id)}
                title={note.isFavorite ? 'Remove favorite' : 'Favorite note'}
                aria-label={note.isFavorite ? 'Remove favorite' : 'Favorite note'}
                className={`rounded-lg p-1.5 ${
                  note.isFavorite
                    ? 'text-fn-accent'
                    : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${note.isFavorite ? 'fill-current' : ''}`} />
              </button>
              {pageContext?.url && isSafeUrl(pageContext.url, false) && (
                <button
                  type="button"
                  onClick={insertPageLinkIntoNote}
                  title="Attach current webpage link"
                  aria-label="Attach current webpage link"
                  className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
                >
                  <Globe className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLinkPicker((v) => !v)}
                title="Link Recall items"
                aria-label="Link Recall items"
                className={`rounded-lg p-1.5 ${
                  showLinkPicker || linkedItems.length > 0
                    ? 'text-fn-accent'
                    : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void duplicateItem(note.id)}
                title="Duplicate note"
                aria-label="Duplicate note"
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowExportMenu((v) => !v)}
                  title="Export note"
                  aria-label="Export note"
                  className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                {showExportMenu && (
                  <div className="absolute right-0 top-8 z-30 w-40 rounded-xl border border-fn-border bg-fn-bg p-1 shadow-fn-panel">
                    <button
                      type="button"
                      onClick={() => {
                        triggerFileDownload(
                          itemToMarkdown(note, folderName),
                          `${sanitizeFileName(note.title)}.md`,
                          'text/markdown;charset=utf-8',
                        );
                        setShowExportMenu(false);
                        showToast('Exported Markdown (.md)', 'success');
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-fn-bgSecondary"
                    >
                      Export Markdown (.md)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerFileDownload(
                          itemToPlainText(note, folderName),
                          `${sanitizeFileName(note.title)}.txt`,
                          'text/plain;charset=utf-8',
                        );
                        setShowExportMenu(false);
                        showToast('Exported Plain Text (.txt)', 'success');
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-fn-bgSecondary"
                    >
                      Export Plain Text (.txt)
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => void toggleArchive(note.id)}
                title={note.isArchived ? 'Unarchive note' : 'Archive note'}
                aria-label={note.isArchived ? 'Unarchive note' : 'Archive note'}
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
              >
                {note.isArchived ? (
                  <ArchiveRestore className="h-3.5 w-3.5" />
                ) : (
                  <Archive className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void softDeleteItem(note.id)}
                title="Move to Recently Deleted"
                aria-label="Move to Recently Deleted"
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-red-500/10 hover:text-fn-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void restoreItem(note.id)}
                className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1 text-xs font-semibold text-[#18181B]"
              >
                <RotateCcw className="h-3 w-3" />
                Restore
              </button>
              <button
                type="button"
                onClick={() => setConfirmPermDelete(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
              >
                <Trash2 className="h-3 w-3" />
                Delete Forever
              </button>
            </>
          )}
        </div>
      </div>

      {/* Conflict Resolution Banner */}
      {conflictState?.itemId === note.id && (
        <div className="border-b border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="flex-1">
              <p className="font-semibold text-fn-text">
                Simultaneous edit detected in another tab
              </p>
              <p className="mt-0.5 text-[11px] text-fn-textSecondary">
                Choose how to proceed without losing either version:
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void resolveConflict('keep-mine')}
                  className="rounded-md bg-fn-accent px-2 py-1 text-[11px] font-semibold text-[#18181B]"
                >
                  Keep Mine
                </button>
                <button
                  type="button"
                  onClick={() => void resolveConflict('use-latest')}
                  className="rounded-md border border-fn-border bg-fn-bg px-2 py-1 text-[11px] font-medium"
                >
                  Load Latest
                </button>
                <button
                  type="button"
                  onClick={() => void resolveConflict('save-both')}
                  className="rounded-md border border-fn-border bg-fn-bg px-2 py-1 text-[11px] font-medium"
                >
                  Save Both (Duplicate)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unfinished Draft Recovery Banner */}
      {matchingDraft && !conflictState && (
        <div className="flex items-center justify-between gap-2 border-b border-fn-accent/40 bg-fn-accent/10 px-3 py-1.5 text-xs">
          <span>
            Recovered an unsaved local draft from {formatRelativeDate(matchingDraft.updatedAt)}.
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLocalTitle(matchingDraft.title);
                setLocalTitleManual(matchingDraft.titleManual);
                setLocalHtml(matchingDraft.contentHtml);
                setLocalText(matchingDraft.contentText);
                setDismissedDraftPrompt(true);
                scheduleSave({
                  title: matchingDraft.title,
                  titleManual: matchingDraft.titleManual,
                  contentHtml: matchingDraft.contentHtml,
                  contentText: matchingDraft.contentText,
                  attachmentIds: localAttachments,
                });
              }}
              className="rounded bg-fn-accent px-2 py-0.5 text-[11px] font-semibold text-[#18181B]"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={() => {
                setDismissedDraftPrompt(true);
                void deleteDraft(note.id);
              }}
              className="rounded px-1.5 py-0.5 text-[11px] text-fn-textSecondary hover:text-fn-text"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Title & Metadata Header */}
      <div className="border-b border-fn-border/70 px-3.5 py-2.5 space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={localTitle}
            onChange={(e) => handleTitleChange(e.target.value)}
            disabled={isTrashed}
            placeholder="Untitled Note (auto-filled from first line)"
            aria-label="Note title"
            className="w-full bg-transparent text-base font-semibold text-fn-text placeholder:text-fn-textSecondary/70 focus:outline-none"
          />
          {localTitleManual && !isTrashed && (
            <button
              type="button"
              title="Reset to auto-title from first line"
              onClick={() => {
                const auto = deriveTitleFromContent(localText, 'Untitled Note');
                setLocalTitleManual(false);
                setLocalTitle(auto);
                scheduleSave({
                  title: auto,
                  titleManual: false,
                  contentHtml: localHtml,
                  contentText: localText,
                  attachmentIds: localAttachments,
                });
              }}
              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
            >
              Auto
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center gap-1 rounded-md border border-fn-border bg-fn-bgSecondary px-2 py-0.5">
            <FolderOpen className="h-3 w-3 text-fn-textSecondary" />
            <select
              value={note.folderId ?? ''}
              disabled={isTrashed}
              aria-label="Select folder"
              onChange={(e) => {
                const nextFolder = e.target.value || null;
                void updateItem(note.id, latestPayloadRef.current.revision, {
                  folderId: nextFolder,
                });
              }}
              className="bg-transparent text-[11px] font-medium text-fn-text outline-none cursor-pointer"
            >
              <option value="">No Folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {note.source?.url && (
            <a
              href={note.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-[190px] items-center gap-1 truncate rounded-md border border-fn-border bg-fn-bgSecondary px-2 py-0.5 text-[11px] text-fn-textSecondary hover:text-fn-text"
              title={note.source.url}
            >
              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{note.source.domain || note.source.title}</span>
            </a>
          )}
        </div>

        {!isTrashed && (
          <TagInput
            tags={note.tags}
            onChange={(nextTags) => {
              void updateItem(note.id, latestPayloadRef.current.revision, { tags: nextTags });
            }}
          />
        )}
      </div>

      {/* Linked Recall Items Section */}
      {(showLinkPicker || linkedItems.length > 0) && (
        <div className="border-b border-fn-border bg-fn-bgSecondary/60 px-3 py-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
              Linked Recall Memories ({linkedItems.length})
            </span>
            {!isTrashed && (
              <button
                type="button"
                onClick={() => setShowLinkPicker((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-fn-accent hover:underline"
              >
                <Plus className="h-3 w-3" />
                {showLinkPicker ? 'Done' : 'Link Recall'}
              </button>
            )}
          </div>

          {linkedItems.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {linkedItems.map((linked) => (
                <div
                  key={linked.id}
                  className="inline-flex items-center gap-1 rounded-md border border-fn-border bg-fn-bg px-2 py-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      useFloatNoteStore.getState().setActiveTab('recall');
                      setSelectedItemId(linked.id);
                    }}
                    className="max-w-[160px] truncate font-medium hover:underline"
                  >
                    {linked.title}
                  </button>
                  {!isTrashed && (
                    <button
                      type="button"
                      onClick={() => void unlinkItems(note.id, linked.id)}
                      aria-label={`Unlink ${linked.title}`}
                      className="text-fn-textSecondary hover:text-fn-danger"
                    >
                      <Unlink className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {showLinkPicker && !isTrashed && (
            <div className="mt-2 max-h-28 overflow-y-auto fn-scrollbar space-y-1 rounded-lg border border-fn-border bg-fn-bg p-1.5">
              {linkableRecallItems.length === 0 ? (
                <p className="p-1 text-[11px] text-fn-textSecondary">
                  No additional Recall items available to link.
                </p>
              ) : (
                linkableRecallItems.slice(0, 12).map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => void linkItems(note.id, rec.id)}
                    className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] hover:bg-fn-bgSecondary"
                  >
                    <span className="truncate font-medium">{rec.title}</span>
                    <span className="ml-2 shrink-0 text-[10px] uppercase text-fn-textSecondary">
                      {rec.recallType}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Lazy-Loaded Rich-Text Editor */}
      <Suspense
        fallback={
          <div className="flex-1 p-4 space-y-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-fn-bgSecondary" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-fn-bgSecondary" />
          </div>
        }
      >
        <LazyTipTapEditor
          itemId={note.id}
          contentHtml={localHtml}
          readOnly={isTrashed}
          compactToolbar={compactToolbar}
          onChange={handleContentChange}
          onImageInserted={(attId) => {
            const nextAtts = localAttachments.includes(attId)
              ? localAttachments
              : [...localAttachments, attId];
            setLocalAttachments(nextAtts);
            latestPayloadRef.current.attachmentIds = nextAtts;
          }}
          onSaveShortcut={() => void flushSave()}
        />
      </Suspense>

      <ConfirmDialog
        open={confirmPermDelete}
        title="Permanently Delete Note?"
        description="This action cannot be undone. The note and any unreferenced attachments will be permanently erased from local storage."
        confirmLabel="Delete Forever"
        onConfirm={() => {
          setConfirmPermDelete(false);
          void permanentDeleteItem(note.id);
        }}
        onCancel={() => setConfirmPermDelete(false)}
      />
    </div>
  );
};
