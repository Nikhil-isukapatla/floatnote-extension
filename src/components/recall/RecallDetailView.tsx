import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Link as LinkIcon,
  Pin,
  Quote,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { CODE_LANGUAGES } from '../../shared/constants/defaults';
import type { MemoryItem } from '../../shared/types/models';
import { itemToMarkdown, itemToPlainText } from '../../shared/utils/export';
import {
  formatFullDateTime,
  sanitizeFileName,
  triggerFileDownload,
} from '../../shared/utils/format';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { AttachmentImage } from '../common/AttachmentImage';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TagInput } from '../common/TagInput';

interface RecallDetailViewProps {
  item: MemoryItem;
  onBack?: () => void;
}

export const RecallDetailView: React.FC<RecallDetailViewProps> = ({ item, onBack }) => {
  const folders = useFloatNoteStore((s) => s.folders);
  const items = useFloatNoteStore((s) => s.items);
  const updateItem = useFloatNoteStore((s) => s.updateItem);
  const togglePin = useFloatNoteStore((s) => s.togglePin);
  const toggleFavorite = useFloatNoteStore((s) => s.toggleFavorite);
  const toggleArchive = useFloatNoteStore((s) => s.toggleArchive);
  const softDeleteItem = useFloatNoteStore((s) => s.softDeleteItem);
  const restoreItem = useFloatNoteStore((s) => s.restoreItem);
  const permanentDeleteItem = useFloatNoteStore((s) => s.permanentDeleteItem);
  const createNote = useFloatNoteStore((s) => s.createNote);
  const linkItems = useFloatNoteStore((s) => s.linkItems);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const [title, setTitle] = useState(item.title);
  const [comment, setComment] = useState(item.personalComment ?? '');
  const [caption, setCaption] = useState(item.caption ?? '');
  const [copied, setCopied] = useState(false);
  const [confirmPermDelete, setConfirmPermDelete] = useState(false);

  const linkedNotes = useMemo(
    () =>
      items.filter(
        (n) => n.kind === 'note' && item.linkedItemIds.includes(n.id) && n.deletedAt === null,
      ),
    [items, item.linkedItemIds],
  );

  const isTrashed = item.deletedAt !== null;
  const folderName = folders.find((f) => f.id === item.folderId)?.name;

  const copyContent = async () => {
    const textToCopy = item.contentText || item.source?.url || item.title;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      showToast('Copied to clipboard', 'success');
    } catch {
      showToast('Clipboard copy blocked by browser', 'error');
    }
  };

  const openAsNote = async () => {
    const escaped = item.contentText.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let html = '';
    if (item.recallType === 'code') {
      html = `<pre><code>${escaped}</code></pre>`;
    } else if (item.attachmentIds[0]) {
      html = `<p><img data-attachment-id="${item.attachmentIds[0]}" src="floatnote-att://${item.attachmentIds[0]}" alt="${item.title.replace(/"/g, '&quot;')}" /></p>`;
    } else if (item.contentText) {
      html = `<blockquote><p>${escaped}</p></blockquote>`;
    }
    if (item.personalComment) {
      html += `<p>${item.personalComment.replace(/</g, '&lt;')}</p>`;
    }
    if (item.source?.url) {
      html += `<p>Source: <a href="${item.source.url}">${item.source.title.replace(/</g, '&lt;')}</a></p>`;
    }

    const note = await createNote({
      title: item.title,
      titleManual: true,
      contentHtml: html || '<p></p>',
      contentText: item.contentText,
      folderId: item.folderId,
      tags: [...item.tags],
      source: item.source,
      attachmentIds: [...item.attachmentIds],
      linkedItemIds: [item.id],
    });
    if (note) {
      await linkItems(note.id, item.id);
      showToast('Created linked Note from Recall item', 'success');
    }
  };

  const typeBadge = (() => {
    switch (item.recallType) {
      case 'code':
        return { label: 'Code', icon: <Code2 className="h-3.5 w-3.5" /> };
      case 'link':
        return { label: 'Link', icon: <LinkIcon className="h-3.5 w-3.5" /> };
      case 'image':
        return { label: 'Image', icon: <ImageIcon className="h-3.5 w-3.5" /> };
      case 'screenshot':
        return { label: 'Screenshot', icon: <Camera className="h-3.5 w-3.5" /> };
      default:
        return { label: 'Text', icon: <Quote className="h-3.5 w-3.5" /> };
    }
  })();

  return (
    <div className="flex h-full flex-col bg-fn-bg text-fn-text">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-fn-border px-3 py-2">
        <div className="flex items-center gap-1.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Recall library"
              className="rounded-lg p-1 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-fn-accent/15 px-2 py-0.5 text-[11px] font-semibold text-fn-text">
            {typeBadge.icon}
            <span>{typeBadge.label}</span>
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          {!isTrashed ? (
            <>
              <button
                type="button"
                onClick={() => void togglePin(item.id)}
                title={item.isPinned ? 'Unpin' : 'Pin'}
                className={`rounded-lg p-1.5 ${
                  item.isPinned
                    ? 'bg-fn-accent/20 text-fn-accent'
                    : 'text-fn-textSecondary hover:bg-fn-bgSecondary'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleFavorite(item.id)}
                title={item.isFavorite ? 'Remove favorite' : 'Favorite'}
                className={`rounded-lg p-1.5 ${
                  item.isFavorite
                    ? 'text-fn-accent'
                    : 'text-fn-textSecondary hover:bg-fn-bgSecondary'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => void openAsNote()}
                title="Create linked Note from this Recall item"
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    itemToMarkdown(item, folderName),
                    `${sanitizeFileName(item.title)}.md`,
                    'text/markdown;charset=utf-8',
                  )
                }
                title="Export Markdown"
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleArchive(item.id)}
                title={item.isArchived ? 'Unarchive' : 'Archive'}
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
              >
                {item.isArchived ? (
                  <ArchiveRestore className="h-3.5 w-3.5" />
                ) : (
                  <Archive className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void softDeleteItem(item.id)}
                title="Move to Recently Deleted"
                className="rounded-lg p-1.5 text-fn-textSecondary hover:bg-red-500/10 hover:text-fn-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void restoreItem(item.id)}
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
                Delete Forever
              </button>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto fn-scrollbar p-3.5 space-y-3 text-xs">
        <input
          type="text"
          value={title}
          disabled={isTrashed}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            if (title.trim() && title !== item.title) {
              void updateItem(item.id, item.revision, {
                title: title.trim(),
                titleManual: true,
              });
            }
          }}
          className="w-full bg-transparent text-base font-semibold text-fn-text outline-none"
          aria-label="Recall item title"
        />

        {/* Source Metadata */}
        {item.source?.url && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-fn-border bg-fn-bgSecondary px-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-medium text-fn-text">{item.source.title}</p>
              <p className="truncate text-[11px] text-fn-textSecondary">
                {item.source.domain} · {formatFullDateTime(item.source.capturedAt)}
              </p>
            </div>
            <a
              href={item.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1 text-[11px] font-semibold text-[#18181B] hover:bg-fn-accentHover"
            >
              <span>Open</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {/* Content / Preview */}
        {(item.recallType === 'image' || item.recallType === 'screenshot') && (
          <div className="space-y-2">
            <AttachmentImage
              attachmentId={item.attachmentIds[0]}
              remoteUrl={item.remoteImageUrl}
              alt={item.caption || item.title}
              className="max-h-64 w-full rounded-xl border border-fn-border object-contain bg-black/5"
            />
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Caption
              </label>
              <input
                type="text"
                value={caption}
                disabled={isTrashed}
                onChange={(e) => setCaption(e.target.value)}
                onBlur={() => {
                  if (caption !== (item.caption ?? '')) {
                    void updateItem(item.id, item.revision, {
                      caption: caption.trim() || undefined,
                    });
                  }
                }}
                placeholder="Add caption…"
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
              />
            </div>
          </div>
        )}

        {item.recallType === 'code' && (
          <div className="rounded-xl border border-fn-border bg-fn-bgSecondary overflow-hidden">
            <div className="flex items-center justify-between border-b border-fn-border px-3 py-1.5">
              <select
                value={item.codeLanguage || 'plaintext'}
                disabled={isTrashed}
                onChange={(e) =>
                  void updateItem(item.id, item.revision, { codeLanguage: e.target.value })
                }
                aria-label="Code language"
                className="bg-transparent text-[11px] font-mono font-medium text-fn-text outline-none"
              >
                {CODE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void copyContent()}
                className="inline-flex items-center gap-1 rounded-md bg-fn-bg px-2 py-0.5 text-[11px] font-medium border border-fn-border hover:border-fn-accent"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copied ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="max-h-64 overflow-auto fn-scrollbar p-3 font-mono text-[12px] leading-relaxed text-fn-text">
              <code>{item.contentText}</code>
            </pre>
          </div>
        )}

        {(item.recallType === 'text' || item.recallType === 'link') && item.contentText && (
          <div className="rounded-xl border border-fn-border bg-fn-bgSecondary p-3 space-y-2">
            <p className="whitespace-pre-wrap leading-relaxed text-fn-text">{item.contentText}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void copyContent()}
                className="inline-flex items-center gap-1 rounded-md border border-fn-border bg-fn-bg px-2 py-1 text-[11px] font-medium hover:border-fn-accent"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Personal Comment */}
        <div>
          <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
            Personal Comments & Context
          </label>
          <textarea
            rows={3}
            value={comment}
            disabled={isTrashed}
            onChange={(e) => setComment(e.target.value)}
            onBlur={() => {
              if (comment !== (item.personalComment ?? '')) {
                void updateItem(item.id, item.revision, {
                  personalComment: comment.trim() || undefined,
                });
              }
            }}
            placeholder="Why did you save this? Add searchable thoughts…"
            className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-2 text-xs outline-none focus:border-fn-accent"
          />
        </div>

        {/* Folder & Tags */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1">
            <FolderOpen className="h-3.5 w-3.5 text-fn-textSecondary" />
            <select
              value={item.folderId ?? ''}
              disabled={isTrashed}
              aria-label="Select folder"
              onChange={(e) =>
                void updateItem(item.id, item.revision, { folderId: e.target.value || null })
              }
              className="bg-transparent text-xs font-medium outline-none cursor-pointer"
            >
              <option value="">No Folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {!isTrashed && (
            <TagInput
              tags={item.tags}
              onChange={(tags) => void updateItem(item.id, item.revision, { tags })}
            />
          )}
        </div>

        {/* Linked Notes */}
        {linkedNotes.length > 0 && (
          <div className="rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
              Linked Notes ({linkedNotes.length})
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {linkedNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    useFloatNoteStore.getState().setActiveTab('notes');
                    useFloatNoteStore.getState().setSelectedItemId(n.id);
                  }}
                  className="rounded-md border border-fn-border bg-fn-bg px-2 py-1 text-[11px] font-medium hover:border-fn-accent"
                >
                  {n.title || 'Untitled Note'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-fn-border/70 pt-2 text-[11px] text-fn-textSecondary">
          <span>Captured {formatFullDateTime(item.createdAt)}</span>
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                itemToPlainText(item, folderName),
                `${sanitizeFileName(item.title)}.txt`,
                'text/plain;charset=utf-8',
              )
            }
            className="hover:text-fn-text hover:underline"
          >
            Export .txt
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmPermDelete}
        title="Permanently Delete Recall Item?"
        description="This item and its unreferenced attachment will be permanently deleted."
        confirmLabel="Delete Forever"
        onConfirm={() => {
          setConfirmPermDelete(false);
          void permanentDeleteItem(item.id);
        }}
        onCancel={() => setConfirmPermDelete(false)}
      />
    </div>
  );
};
