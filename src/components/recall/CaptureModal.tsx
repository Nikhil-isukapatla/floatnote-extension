import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Code2,
  Crop,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  Quote,
  X,
} from 'lucide-react';
import { CODE_LANGUAGES } from '../../shared/constants/defaults';
import { storageClient } from '../../shared/storage/client';
import { computeSimpleChecksum } from '../../shared/utils/export';
import {
  deriveTitleFromContent,
  extractDomain,
  isSafeUrl,
  normalizeUrl,
} from '../../shared/utils/sanitize';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { TagInput } from '../common/TagInput';
import { ScreenshotCropper } from './ScreenshotCropper';

export const CaptureModal: React.FC = () => {
  const captureModal = useFloatNoteStore((s) => s.captureModal);
  const items = useFloatNoteStore((s) => s.items);
  const folders = useFloatNoteStore((s) => s.folders);
  const preferences = useFloatNoteStore((s) => s.preferences);

  const setCaptureModal = useFloatNoteStore((s) => s.setCaptureModal);
  const createRecallItem = useFloatNoteStore((s) => s.createRecallItem);
  const createNote = useFloatNoteStore((s) => s.createNote);
  const updateItem = useFloatNoteStore((s) => s.updateItem);
  const setActiveTab = useFloatNoteStore((s) => s.setActiveTab);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const [mode, setMode] = useState<'text' | 'link' | 'image' | 'screenshot' | 'code'>(
    captureModal?.mode ?? 'text',
  );
  const [title, setTitle] = useState(() => {
    if (captureModal?.mode === 'link') return captureModal.sourceTitle ?? '';
    if (captureModal?.mode === 'screenshot') {
      return captureModal.sourceTitle
        ? `Screenshot — ${captureModal.sourceTitle}`
        : 'Tab Screenshot';
    }
    if (captureModal?.mode === 'code') {
      return captureModal.sourceTitle
        ? `Code from ${extractDomain(captureModal.sourceUrl ?? '')}`
        : 'Code Snippet';
    }
    return captureModal?.initialText
      ? deriveTitleFromContent(captureModal.initialText, 'Saved Highlight')
      : (captureModal?.sourceTitle ?? '');
  });
  const [contentText, setContentText] = useState(captureModal?.initialText ?? '');
  const [sourceUrl, setSourceUrl] = useState(captureModal?.sourceUrl ?? '');
  const [sourceTitle, setSourceTitle] = useState(captureModal?.sourceTitle ?? '');
  const [codeLanguage, setCodeLanguage] = useState<string>('typescript');
  const [caption, setCaption] = useState('');
  const [personalComment, setPersonalComment] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(
    captureModal?.initialImageDataUrl,
  );
  const [isCropping, setIsCropping] = useState(false);
  const [destination, setDestination] = useState<'recall' | 'new-note' | 'existing-note'>(
    preferences.defaultCaptureBehavior === 'note' ? 'new-note' : 'recall',
  );
  const [targetNoteId, setTargetNoteId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingNotes = useMemo(
    () =>
      items
        .filter((i) => i.kind === 'note' && i.deletedAt === null && !i.isArchived)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [items],
  );

  const duplicateLinkItem = useMemo(() => {
    if (mode !== 'link' || !sourceUrl.trim()) return undefined;
    const normalized = normalizeUrl(sourceUrl);
    return items.find(
      (i) =>
        i.kind === 'recall' &&
        i.recallType === 'link' &&
        i.deletedAt === null &&
        i.source?.url &&
        normalizeUrl(i.source.url) === normalized,
    );
  }, [mode, sourceUrl, items]);

  if (!captureModal) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'link' && !isSafeUrl(sourceUrl, false)) {
      setError('Please enter a valid http:// or https:// URL.');
      return;
    }
    if ((mode === 'text' || mode === 'code') && !contentText.trim()) {
      setError('Please enter content to capture.');
      return;
    }
    if (mode === 'screenshot' && !imageDataUrl) {
      setError('No screenshot image available.');
      return;
    }

    setSaving(true);
    try {
      const attachmentIds: string[] = [];
      if (imageDataUrl) {
        const checksum = await computeSimpleChecksum(imageDataUrl);
        const savedAtt = await storageClient.saveAttachment({
          mimeType: 'image/png',
          fileName: mode === 'screenshot' ? 'screenshot.png' : 'captured-image.png',
          sizeBytes: imageDataUrl.length,
          checksum,
          dataUrl: imageDataUrl,
        });
        attachmentIds.push(savedAtt.id);
      }

      const sourceMeta =
        preferences.autoSourceMetadata && sourceUrl && isSafeUrl(sourceUrl, false)
          ? {
              url: sourceUrl.trim(),
              title: (sourceTitle || sourceUrl).trim(),
              domain: extractDomain(sourceUrl),
              capturedAt: Date.now(),
            }
          : undefined;

      if (destination === 'existing-note' && targetNoteId) {
        const target = items.find((i) => i.id === targetNoteId);
        if (target) {
          const escapedText = contentText.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
          let blockHtml = '';
          if (mode === 'code') {
            blockHtml = `<pre><code>${escapedText}</code></pre>`;
          } else if (mode === 'link' && sourceMeta) {
            blockHtml = `<p><a href="${sourceMeta.url}">${sourceMeta.title.replace(/</g, '&lt;')}</a></p>`;
          } else if (attachmentIds[0]) {
            blockHtml = `<p><img data-attachment-id="${attachmentIds[0]}" src="floatnote-att://${attachmentIds[0]}" alt="${(caption || title || 'Screenshot').replace(/"/g, '&quot;')}" /></p>`;
          } else {
            blockHtml = `<blockquote><p>${escapedText}</p></blockquote>`;
          }
          if (sourceMeta && mode !== 'link') {
            blockHtml += `<p><em>Source: <a href="${sourceMeta.url}">${sourceMeta.title.replace(/</g, '&lt;')}</a></em></p>`;
          }
          const updated = await updateItem(target.id, target.revision, {
            contentHtml: `${target.contentHtml}${blockHtml}`,
            contentText:
              `${target.contentText}\n${contentText || sourceMeta?.url || caption}`.trim(),
            attachmentIds: [...target.attachmentIds, ...attachmentIds],
          });
          if (updated) {
            setCaptureModal(null);
            setActiveTab('notes');
            setSelectedItemId(updated.id);
            showToast('Inserted capture into note', 'success');
          }
          setSaving(false);
          return;
        }
      }

      if (destination === 'new-note') {
        const escapedText = contentText.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
        let html = '';
        if (mode === 'code') {
          html = `<pre><code>${escapedText}</code></pre>`;
        } else if (attachmentIds[0]) {
          html = `<p><img data-attachment-id="${attachmentIds[0]}" src="floatnote-att://${attachmentIds[0]}" alt="${(caption || title || 'Capture').replace(/"/g, '&quot;')}" /></p>`;
          if (caption) html += `<p>${caption.replace(/</g, '&lt;')}</p>`;
        } else if (mode === 'link' && sourceMeta) {
          html = `<p><a href="${sourceMeta.url}">${sourceMeta.title.replace(/</g, '&lt;')}</a></p>`;
          if (contentText) html += `<p>${escapedText}</p>`;
        } else {
          html = `<p>${escapedText}</p>`;
        }
        if (personalComment.trim()) {
          html += `<p>${personalComment.trim().replace(/</g, '&lt;')}</p>`;
        }
        if (sourceMeta) {
          html += `<blockquote><p>Captured from <a href="${sourceMeta.url}">${sourceMeta.title.replace(/</g, '&lt;')}</a></p></blockquote>`;
        }

        const note = await createNote({
          title: title.trim() || 'Captured Note',
          titleManual: Boolean(title.trim()),
          contentHtml: html,
          contentText: [contentText, caption, personalComment, sourceMeta?.url]
            .filter(Boolean)
            .join('\n'),
          folderId,
          tags,
          source: sourceMeta,
          attachmentIds,
        });
        if (note) {
          setCaptureModal(null);
          showToast('Saved capture as a new note', 'success');
        }
        setSaving(false);
        return;
      }

      // Save to Recall library
      const created = await createRecallItem({
        kind: 'recall',
        recallType: mode,
        title: title.trim() || (mode === 'link' ? sourceTitle || sourceUrl : 'Saved Capture'),
        titleManual: Boolean(title.trim()),
        contentHtml: '',
        contentText:
          mode === 'link'
            ? [sourceTitle, sourceUrl, contentText].filter(Boolean).join('\n')
            : contentText,
        codeLanguage: mode === 'code' ? codeLanguage : undefined,
        caption: caption.trim() || undefined,
        personalComment: personalComment.trim() || undefined,
        folderId,
        tags,
        isPinned: false,
        isFavorite: false,
        isArchived: false,
        source: sourceMeta,
        attachmentIds,
        remoteImageUrl: captureModal.initialRemoteImageUrl,
        linkedItemIds: [],
      });

      if (created) {
        setCaptureModal(null);
        setActiveTab('recall');
        setSelectedItemId(created.id);
        showToast('Saved to Recall memory', 'success');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Capture failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Capture to FloatNote"
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-fn-border bg-fn-bg text-fn-text shadow-fn-panel"
      >
        <div className="flex items-center justify-between border-b border-fn-border px-4 py-2.5">
          <div className="flex items-center gap-2">
            {mode === 'text' && <Quote className="h-4 w-4 text-fn-accent" />}
            {mode === 'link' && <LinkIcon className="h-4 w-4 text-fn-accent" />}
            {mode === 'code' && <Code2 className="h-4 w-4 text-fn-accent" />}
            {mode === 'screenshot' && <Camera className="h-4 w-4 text-fn-accent" />}
            {mode === 'image' && <ImageIcon className="h-4 w-4 text-fn-accent" />}
            <h3 className="text-sm font-semibold">Quick Capture</h3>
          </div>
          <button
            type="button"
            onClick={() => setCaptureModal(null)}
            aria-label="Close capture modal"
            className="rounded-lg p-1 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 border-b border-fn-border bg-fn-bgSecondary/60 px-3 py-1.5">
          {(['text', 'link', 'code', 'screenshot'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setIsCropping(false);
              }}
              className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                mode === m
                  ? 'bg-fn-accent text-[#18181B]'
                  : 'text-fn-textSecondary hover:bg-fn-bg hover:text-fn-text'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto fn-scrollbar p-3.5 space-y-3 text-xs">
          {/* Duplicate URL Notice */}
          {duplicateLinkItem && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px]">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-semibold">Already saved in Recall</p>
                  <p className="text-fn-textSecondary">
                    You previously captured this URL. Save again to keep another snapshot, or open
                    the existing entry.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCaptureModal(null);
                  setActiveTab('recall');
                  setSelectedItemId(duplicateLinkItem.id);
                }}
                className="shrink-0 rounded-md bg-fn-bg px-2 py-1 font-semibold border border-fn-border hover:bg-fn-bgSecondary"
              >
                Open
              </button>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Descriptive title…"
              className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
            />
          </div>

          {mode === 'screenshot' && imageDataUrl && (
            <div className="space-y-2">
              {isCropping ? (
                <ScreenshotCropper
                  imageDataUrl={imageDataUrl}
                  onApplyCrop={(cropped) => {
                    setImageDataUrl(cropped);
                    setIsCropping(false);
                  }}
                  onCancel={() => setIsCropping(false)}
                />
              ) : (
                <div className="space-y-1.5">
                  <img
                    src={imageDataUrl}
                    alt="Captured screenshot"
                    className="max-h-48 w-full rounded-lg border border-fn-border object-contain bg-black/5"
                  />
                  <button
                    type="button"
                    onClick={() => setIsCropping(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1 text-[11px] font-medium hover:border-fn-accent"
                  >
                    <Crop className="h-3 w-3 text-fn-accent" />
                    Crop Screenshot
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'code' && (
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Language
              </label>
              <select
                value={codeLanguage}
                onChange={(e) => setCodeLanguage(e.target.value)}
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
              >
                {CODE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(mode === 'text' || mode === 'code' || mode === 'link') && (
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                {mode === 'code'
                  ? 'Code Snippet'
                  : mode === 'link'
                    ? 'Description / Key Takeaway (Optional)'
                    : 'Captured Text'}
              </label>
              <textarea
                rows={mode === 'link' ? 2 : 4}
                value={contentText}
                onChange={(e) => setContentText(e.target.value)}
                placeholder={
                  mode === 'code'
                    ? 'Paste or type code snippet…'
                    : mode === 'link'
                      ? 'Why is this page useful?'
                      : 'Highlighted or typed text…'
                }
                className={`w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent ${
                  mode === 'code' ? 'font-mono' : ''
                }`}
              />
            </div>
          )}

          {(mode === 'screenshot' || mode === 'image') && (
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Caption (Optional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Describe this visual capture…"
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Source Page Title
              </label>
              <input
                type="text"
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
                placeholder="Webpage title…"
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Source URL
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://…"
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
              Personal Comment (Optional)
            </label>
            <input
              type="text"
              value={personalComment}
              onChange={(e) => setPersonalComment(e.target.value)}
              placeholder="Add your own thought or context…"
              className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Collection / Folder
              </label>
              <select
                value={folderId ?? ''}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2 py-1.5 text-xs outline-none focus:border-fn-accent"
              >
                <option value="">No Folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Save Destination
              </label>
              <select
                value={destination}
                onChange={(e) =>
                  setDestination(e.target.value as 'recall' | 'new-note' | 'existing-note')
                }
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2 py-1.5 text-xs outline-none focus:border-fn-accent"
              >
                <option value="recall">Recall Library</option>
                <option value="new-note">New Note</option>
                <option value="existing-note" disabled={existingNotes.length === 0}>
                  Insert into Existing Note
                </option>
              </select>
            </div>
          </div>

          {destination === 'existing-note' && (
            <div>
              <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">
                Target Note
              </label>
              <select
                value={targetNoteId || existingNotes[0]?.id || ''}
                onChange={(e) => setTargetNoteId(e.target.value)}
                className="w-full rounded-lg border border-fn-border bg-fn-bgSecondary px-2 py-1.5 text-xs outline-none focus:border-fn-accent"
              >
                {existingNotes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title || 'Untitled Note'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-fn-textSecondary mb-1">Tags</label>
            <TagInput tags={tags} onChange={setTags} />
          </div>

          {error && (
            <p
              className="rounded-lg bg-red-500/10 px-2.5 py-1.5 text-[11px] text-fn-danger"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-fn-border px-4 py-2.5">
          <button
            type="button"
            onClick={() => setCaptureModal(null)}
            className="rounded-lg border border-fn-border px-3 py-1.5 text-xs font-medium text-fn-textSecondary hover:text-fn-text"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-fn-accent px-3.5 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-fn-accentHover disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving…' : 'Save Capture'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
