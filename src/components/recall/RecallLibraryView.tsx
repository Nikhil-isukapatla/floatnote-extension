import React, { useMemo, useState } from 'react';
import {
  Archive,
  Bookmark,
  Camera,
  Code2,
  ExternalLink,
  Image as ImageIcon,
  LayoutGrid,
  Link as LinkIcon,
  List,
  Plus,
  Quote,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import type { MemoryItem, RecallFilterView } from '../../shared/types/models';
import { formatRelativeDate, truncateText } from '../../shared/utils/format';
import { sortMemoryItems } from '../../shared/utils/search';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { AttachmentImage } from '../common/AttachmentImage';
import { ConfirmDialog } from '../common/ConfirmDialog';
import type { PageContextInfo } from '../notes/NoteEditorView';
import { RecallDetailView } from './RecallDetailView';

interface RecallLibraryViewProps {
  pageContext?: PageContextInfo;
  splitLayout?: boolean;
}

export const RecallLibraryView: React.FC<RecallLibraryViewProps> = ({
  pageContext,
  splitLayout = false,
}) => {
  const items = useFloatNoteStore((s) => s.items);
  const folders = useFloatNoteStore((s) => s.folders);
  const recallFilter = useFloatNoteStore((s) => s.recallFilter);
  const selectedItemId = useFloatNoteStore((s) => s.selectedItemId);
  const preferences = useFloatNoteStore((s) => s.preferences);

  const setRecallFilter = useFloatNoteStore((s) => s.setRecallFilter);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const setCaptureModal = useFloatNoteStore((s) => s.setCaptureModal);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);
  const restoreItem = useFloatNoteStore((s) => s.restoreItem);
  const permanentDeleteItem = useFloatNoteStore((s) => s.permanentDeleteItem);
  const emptyTrash = useFloatNoteStore((s) => s.emptyTrash);

  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const recallItems = useMemo(() => items.filter((i) => i.kind === 'recall'), [items]);

  const filteredItems = useMemo(() => {
    const filtered = recallItems.filter((it) => {
      if (recallFilter === 'trash') return it.deletedAt !== null;
      if (it.deletedAt !== null) return false;
      if (recallFilter === 'archived') return it.isArchived;
      if (it.isArchived) return false;
      if (recallFilter === 'favorites') return it.isFavorite;
      if (typeof recallFilter === 'object' && 'folderId' in recallFilter) {
        return it.folderId === recallFilter.folderId;
      }
      if (typeof recallFilter === 'object' && 'tag' in recallFilter) {
        return it.tags.includes(recallFilter.tag);
      }
      if (recallFilter !== 'all') {
        return it.recallType === recallFilter;
      }
      return true;
    });
    return sortMemoryItems(filtered, preferences.defaultSort, preferences.defaultSortDirection);
  }, [recallItems, recallFilter, preferences.defaultSort, preferences.defaultSortDirection]);

  const activeItem = useMemo(
    () => recallItems.find((i) => i.id === selectedItemId) ?? null,
    [recallItems, selectedItemId],
  );

  if (activeItem && !splitLayout) {
    return <RecallDetailView item={activeItem} onBack={() => setSelectedItemId(null)} />;
  }

  const filterPill = (label: string, target: RecallFilterView, icon?: React.ReactNode) => {
    const active = JSON.stringify(recallFilter) === JSON.stringify(target);
    return (
      <button
        type="button"
        onClick={() => setRecallFilter(target)}
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
          active
            ? 'bg-fn-accent text-[#18181B]'
            : 'border border-fn-border bg-fn-bg text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
        }`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  const viewMode = preferences.recallViewMode;

  const listPane = (
    <div className="flex h-full flex-col bg-fn-bg text-fn-text">
      <div className="border-b border-fn-border px-3 py-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold">Recall Memory</h2>
            <span className="rounded-full bg-fn-bgSecondary px-2 py-0.5 text-[11px] text-fn-textSecondary">
              {filteredItems.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <div className="inline-flex rounded-lg border border-fn-border bg-fn-bgSecondary p-0.5">
              <button
                type="button"
                onClick={() => void updatePreferences({ recallViewMode: 'list' })}
                title="List view"
                aria-label="List view"
                className={`rounded-md p-1 ${
                  viewMode === 'list' ? 'bg-fn-bg text-fn-text shadow-sm' : 'text-fn-textSecondary'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void updatePreferences({ recallViewMode: 'grid' })}
                title="Grid view"
                aria-label="Grid view"
                className={`rounded-md p-1 ${
                  viewMode === 'grid' ? 'bg-fn-bg text-fn-text shadow-sm' : 'text-fn-textSecondary'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setCaptureModal({
                  mode: 'text',
                  sourceUrl: pageContext?.url,
                  sourceTitle: pageContext?.title,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1 text-xs font-semibold text-[#18181B] hover:bg-fn-accentHover"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 fn-scrollbar">
          {filterPill('All', 'all')}
          {filterPill('Text', 'text', <Quote className="h-2.5 w-2.5" />)}
          {filterPill('Links', 'link', <LinkIcon className="h-2.5 w-2.5" />)}
          {filterPill('Images', 'image', <ImageIcon className="h-2.5 w-2.5" />)}
          {filterPill('Screenshots', 'screenshot', <Camera className="h-2.5 w-2.5" />)}
          {filterPill('Code', 'code', <Code2 className="h-2.5 w-2.5" />)}
          {filterPill('Favorites', 'favorites', <Star className="h-2.5 w-2.5" />)}
          {filterPill('Archived', 'archived', <Archive className="h-2.5 w-2.5" />)}
          {filterPill('Trash', 'trash', <Trash2 className="h-2.5 w-2.5" />)}
          {folders.map((folder) =>
            filterPill(
              folder.name,
              { folderId: folder.id },
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: folder.color || '#EAB308' }}
              />,
            ),
          )}
        </div>
      </div>

      {recallFilter === 'trash' && filteredItems.length > 0 && (
        <div className="flex items-center justify-between border-b border-fn-border bg-red-500/5 px-3 py-1.5 text-xs">
          <span className="text-fn-textSecondary">Deleted Recall items</span>
          <button
            type="button"
            onClick={() => setConfirmEmptyTrash(true)}
            className="font-semibold text-fn-danger hover:underline"
          >
            Empty Trash
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto fn-scrollbar p-2.5">
        {filteredItems.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-fn-bgSecondary text-fn-textSecondary">
              <Bookmark className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium">No captured memories yet</p>
            <p className="mt-1 text-xs text-fn-textSecondary max-w-[240px]">
              Highlight text on any webpage, right-click images or links, or capture a screenshot to
              build your personal internet memory.
            </p>
            {recallFilter !== 'trash' && (
              <button
                type="button"
                onClick={() =>
                  setCaptureModal({
                    mode: 'link',
                    sourceUrl: pageContext?.url,
                    sourceTitle: pageContext?.title,
                  })
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-fn-accent px-3 py-1.5 text-xs font-semibold text-[#18181B]"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Current Page
              </button>
            )}
          </div>
        ) : (
          <div className={viewMode === 'grid' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
            {filteredItems.map((item) => (
              <RecallCard
                key={item.id}
                item={item}
                grid={viewMode === 'grid'}
                selected={selectedItemId === item.id}
                onSelect={() => setSelectedItemId(item.id)}
                onRestore={() => void restoreItem(item.id)}
                onPermDelete={() => void permanentDeleteItem(item.id)}
              />
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmEmptyTrash}
        title="Empty Recently Deleted?"
        description="All items in Trash will be permanently deleted."
        confirmLabel="Empty Trash"
        onConfirm={() => {
          setConfirmEmptyTrash(false);
          void emptyTrash();
        }}
        onCancel={() => setConfirmEmptyTrash(false)}
      />
    </div>
  );

  if (!splitLayout) {
    return listPane;
  }

  return (
    <div className="grid h-full grid-cols-1 md:grid-cols-[340px_1fr]">
      <div className="border-r border-fn-border min-h-0 overflow-hidden">{listPane}</div>
      <div className="min-h-0 overflow-hidden">
        {activeItem ? (
          <RecallDetailView item={activeItem} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-fn-textSecondary">
            <Bookmark className="h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium text-fn-text">
              Select a Recall memory to inspect
            </p>
            <p className="mt-1 text-xs">
              View source links, copy code snippets, annotate captions, or link memories to Notes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

const RecallCard: React.FC<{
  item: MemoryItem;
  grid: boolean;
  selected: boolean;
  onSelect: () => void;
  onRestore: () => void;
  onPermDelete: () => void;
}> = ({ item, grid, selected, onSelect, onRestore, onPermDelete }) => {
  const icon = (() => {
    switch (item.recallType) {
      case 'code':
        return <Code2 className="h-3.5 w-3.5 text-fn-accent" />;
      case 'link':
        return <LinkIcon className="h-3.5 w-3.5 text-fn-accent" />;
      case 'image':
        return <ImageIcon className="h-3.5 w-3.5 text-fn-accent" />;
      case 'screenshot':
        return <Camera className="h-3.5 w-3.5 text-fn-accent" />;
      default:
        return <Quote className="h-3.5 w-3.5 text-fn-accent" />;
    }
  })();

  const hasVisual =
    (item.recallType === 'image' || item.recallType === 'screenshot') &&
    (item.attachmentIds.length > 0 || item.remoteImageUrl);

  return (
    <div
      className={`rounded-xl border p-2.5 transition-colors ${
        selected
          ? 'border-fn-accent bg-fn-accent/10'
          : 'border-fn-border bg-fn-bg hover:bg-fn-bgSecondary/70'
      }`}
    >
      <button type="button" onClick={onSelect} className="w-full text-left focus:outline-none">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-fn-textSecondary">
            {icon}
            <span>{item.recallType || 'text'}</span>
          </span>
          <span className="text-[10px] text-fn-textSecondary">
            {formatRelativeDate(item.updatedAt)}
          </span>
        </div>

        <p className="mt-1 truncate text-xs font-semibold text-fn-text">{item.title}</p>

        {hasVisual && (
          <div className="mt-1.5">
            <AttachmentImage
              attachmentId={item.attachmentIds[0]}
              remoteUrl={item.remoteImageUrl}
              alt={item.caption || item.title}
              className={`${grid ? 'h-24' : 'h-28'} w-full rounded-lg border border-fn-border object-cover`}
            />
          </div>
        )}

        {item.recallType === 'code' ? (
          <pre className="mt-1.5 max-h-16 overflow-hidden rounded-md bg-fn-bgSecondary p-1.5 font-mono text-[10px] text-fn-textSecondary">
            {truncateText(item.contentText, grid ? 80 : 120)}
          </pre>
        ) : (
          item.contentText && (
            <p className="mt-1 line-clamp-2 text-[11px] text-fn-textSecondary">
              {truncateText(item.contentText, grid ? 70 : 110)}
            </p>
          )
        )}

        <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] text-fn-textSecondary">
          <span className="truncate">{item.source?.domain || 'Local capture'}</span>
          {item.source?.url && <ExternalLink className="h-2.5 w-2.5 shrink-0" />}
        </div>
      </button>

      {item.deletedAt !== null && (
        <div className="mt-2 flex items-center justify-end gap-2 border-t border-fn-border/60 pt-1.5">
          <button
            type="button"
            onClick={onRestore}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-fn-accent hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Restore
          </button>
          <button
            type="button"
            onClick={onPermDelete}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-fn-danger hover:underline"
          >
            <Trash2 className="h-3 w-3" />
            Delete
          </button>
        </div>
      )}
    </div>
  );
};
