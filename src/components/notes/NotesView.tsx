import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  FileText,
  FolderPlus,
  Folders,
  Pin,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Pencil,
} from 'lucide-react';
import type { NotesFilterView, SortDirection, SortField } from '../../shared/types/models';
import { formatRelativeDate, truncateText } from '../../shared/utils/format';
import { sortMemoryItems } from '../../shared/utils/search';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { NoteEditorView, type PageContextInfo } from './NoteEditorView';

interface NotesViewProps {
  pageContext?: PageContextInfo;
  splitLayout?: boolean;
  registerFlushHandler?: (flushFn: () => Promise<void>) => void;
}

export const NotesView: React.FC<NotesViewProps> = ({
  pageContext,
  splitLayout = false,
  registerFlushHandler,
}) => {
  const items = useFloatNoteStore((s) => s.items);
  const folders = useFloatNoteStore((s) => s.folders);
  const notesFilter = useFloatNoteStore((s) => s.notesFilter);
  const selectedItemId = useFloatNoteStore((s) => s.selectedItemId);
  const preferences = useFloatNoteStore((s) => s.preferences);

  const setNotesFilter = useFloatNoteStore((s) => s.setNotesFilter);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const createNote = useFloatNoteStore((s) => s.createNote);
  const createFolder = useFloatNoteStore((s) => s.createFolder);
  const renameFolder = useFloatNoteStore((s) => s.renameFolder);
  const deleteFolder = useFloatNoteStore((s) => s.deleteFolder);
  const createSuggestedCollections = useFloatNoteStore((s) => s.createSuggestedCollections);
  const emptyTrash = useFloatNoteStore((s) => s.emptyTrash);
  const restoreItem = useFloatNoteStore((s) => s.restoreItem);
  const permanentDeleteItem = useFloatNoteStore((s) => s.permanentDeleteItem);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);

  const [showFolderBar, setShowFolderBar] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [pendingDeleteFolderId, setPendingDeleteFolderId] = useState<string | null>(null);

  const sortField = preferences.defaultSort;
  const sortDirection = preferences.defaultSortDirection;

  const noteItems = useMemo(() => items.filter((i) => i.kind === 'note'), [items]);

  const filteredNotes = useMemo(() => {
    const filtered = noteItems.filter((note) => {
      if (notesFilter === 'trash') return note.deletedAt !== null;
      if (note.deletedAt !== null) return false;
      if (notesFilter === 'archived') return note.isArchived;
      if (note.isArchived) return false;
      if (notesFilter === 'pinned') return note.isPinned;
      if (notesFilter === 'favorites') return note.isFavorite;
      if (typeof notesFilter === 'object' && 'folderId' in notesFilter) {
        return note.folderId === notesFilter.folderId;
      }
      if (typeof notesFilter === 'object' && 'tag' in notesFilter) {
        return note.tags.includes(notesFilter.tag);
      }
      return true;
    });
    return sortMemoryItems(filtered, sortField, sortDirection);
  }, [noteItems, notesFilter, sortField, sortDirection]);

  const pinnedNotes = useMemo(
    () => (notesFilter === 'all' ? filteredNotes.filter((n) => n.isPinned) : []),
    [filteredNotes, notesFilter],
  );
  const regularNotes = useMemo(
    () => (notesFilter === 'all' ? filteredNotes.filter((n) => !n.isPinned) : filteredNotes),
    [filteredNotes, notesFilter],
  );

  const activeNote = useMemo(
    () => noteItems.find((n) => n.id === selectedItemId) ?? null,
    [noteItems, selectedItemId],
  );

  const trashCount = useMemo(() => items.filter((i) => i.deletedAt !== null).length, [items]);

  const cycleSort = (field: SortField) => {
    const nextDir: SortDirection = sortField === field && sortDirection === 'desc' ? 'asc' : 'desc';
    void updatePreferences({ defaultSort: field, defaultSortDirection: nextDir });
  };

  if (activeNote && !splitLayout) {
    return (
      <NoteEditorView
        note={activeNote}
        pageContext={pageContext}
        compactToolbar
        onBack={() => setSelectedItemId(null)}
        registerFlushHandler={registerFlushHandler}
      />
    );
  }

  const filterPill = (label: string, target: NotesFilterView, icon?: React.ReactNode) => {
    const active = JSON.stringify(notesFilter) === JSON.stringify(target);
    return (
      <button
        type="button"
        onClick={() => setNotesFilter(target)}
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

  const listPane = (
    <div className="flex h-full flex-col bg-fn-bg">
      {/* Header Controls */}
      <div className="border-b border-fn-border px-3 py-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold">Notes</h2>
            <span className="rounded-full bg-fn-bgSecondary px-2 py-0.5 text-[11px] text-fn-textSecondary">
              {filteredNotes.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowFolderBar((v) => !v)}
              title="Manage folders & collections"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                showFolderBar
                  ? 'bg-fn-bgSecondary text-fn-text'
                  : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
              }`}
            >
              <Folders className="h-3.5 w-3.5" />
              <span>Folders</span>
            </button>

            <div className="inline-flex items-center gap-1 rounded-lg border border-fn-border bg-fn-bgSecondary px-1.5 py-0.5">
              <ArrowUpDown className="h-3 w-3 text-fn-textSecondary" />
              <select
                value={sortField}
                aria-label="Sort notes by"
                onChange={(e) => cycleSort(e.target.value as SortField)}
                className="bg-transparent text-[11px] font-medium text-fn-text outline-none cursor-pointer"
              >
                <option value="updatedAt">Modified</option>
                <option value="createdAt">Created</option>
                <option value="title">Title</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                const folderId =
                  typeof notesFilter === 'object' && 'folderId' in notesFilter
                    ? notesFilter.folderId
                    : null;
                void createNote({ folderId });
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1 text-xs font-semibold text-[#18181B] hover:bg-fn-accentHover"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 fn-scrollbar">
          {filterPill('All', 'all')}
          {filterPill('Pinned', 'pinned', <Pin className="h-2.5 w-2.5" />)}
          {filterPill('Favorites', 'favorites', <Star className="h-2.5 w-2.5" />)}
          {filterPill('Archived', 'archived', <Archive className="h-2.5 w-2.5" />)}
          {filterPill(
            `Trash${trashCount > 0 ? ` (${trashCount})` : ''}`,
            'trash',
            <Trash2 className="h-2.5 w-2.5" />,
          )}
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

        {/* Inline Folder Management */}
        {showFolderBar && (
          <div className="rounded-xl border border-fn-border bg-fn-bgSecondary p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-fn-text">Collections & Folders</span>
              {folders.length === 0 && (
                <button
                  type="button"
                  onClick={() => void createSuggestedCollections()}
                  className="text-[11px] font-medium text-fn-accent hover:underline"
                >
                  + Add Starter Collections
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newFolderName.trim()) return;
                void createFolder(newFolderName.trim());
                setNewFolderName('');
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New collection (e.g. Research, Work)…"
                className="flex-1 rounded-lg border border-fn-border bg-fn-bg px-2.5 py-1 text-xs outline-none focus:border-fn-accent"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1 text-xs font-semibold text-[#18181B]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>

            {folders.length > 0 && (
              <div className="max-h-32 overflow-y-auto fn-scrollbar space-y-1">
                {folders.map((folder) => {
                  const count = items.filter(
                    (i) => i.folderId === folder.id && i.deletedAt === null,
                  ).length;
                  return (
                    <div
                      key={folder.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-fn-bg px-2 py-1 text-xs"
                    >
                      {editingFolderId === folder.id ? (
                        <form
                          className="flex flex-1 items-center gap-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editingFolderName.trim()) {
                              void renameFolder(folder.id, editingFolderName.trim());
                            }
                            setEditingFolderId(null);
                          }}
                        >
                          <input
                            type="text"
                            value={editingFolderName}
                            onChange={(e) => setEditingFolderName(e.target.value)}
                            className="flex-1 rounded border border-fn-accent px-1.5 py-0.5 text-xs outline-none"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="text-[11px] font-semibold text-fn-accent"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setNotesFilter({ folderId: folder.id })}
                            className="flex flex-1 items-center gap-2 text-left truncate"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: folder.color || '#EAB308' }}
                            />
                            <span className="truncate font-medium">{folder.name}</span>
                            <span className="text-[10px] text-fn-textSecondary">({count})</span>
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFolderId(folder.id);
                                setEditingFolderName(folder.name);
                              }}
                              aria-label={`Rename ${folder.name}`}
                              className="p-1 text-fn-textSecondary hover:text-fn-text"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteFolderId(folder.id)}
                              aria-label={`Delete ${folder.name}`}
                              className="p-1 text-fn-textSecondary hover:text-fn-danger"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Trash Action Header */}
      {notesFilter === 'trash' && filteredNotes.length > 0 && (
        <div className="flex items-center justify-between border-b border-fn-border bg-red-500/5 px-3 py-1.5 text-xs">
          <span className="text-fn-textSecondary">
            Deleted notes can be restored or erased permanently.
          </span>
          <button
            type="button"
            onClick={() => setConfirmEmptyTrash(true)}
            className="font-semibold text-fn-danger hover:underline"
          >
            Empty Trash
          </button>
        </div>
      )}

      {/* Notes List */}
      <div className="flex-1 overflow-y-auto fn-scrollbar p-2.5 space-y-3">
        {filteredNotes.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-fn-bgSecondary text-fn-textSecondary">
              <FileText className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-fn-text">
              {notesFilter === 'trash' ? 'Recently Deleted is empty' : 'No notes here yet'}
            </p>
            <p className="mt-1 text-xs text-fn-textSecondary max-w-[230px]">
              {notesFilter === 'trash'
                ? 'Deleted notes appear here so you can recover them if needed.'
                : 'Create a note to capture ideas, tasks, or snippets without leaving your tab.'}
            </p>
            {notesFilter !== 'trash' && (
              <button
                type="button"
                onClick={() => void createNote()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-fn-accent px-3 py-1.5 text-xs font-semibold text-[#18181B]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create First Note
              </button>
            )}
          </div>
        ) : (
          <>
            {pinnedNotes.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
                  <Pin className="h-3 w-3 text-fn-accent" />
                  <span>Pinned</span>
                </div>
                <div className="space-y-1.5">
                  {pinnedNotes.map((note) => (
                    <NoteRow
                      key={note.id}
                      note={note}
                      selected={selectedItemId === note.id}
                      folderName={folders.find((f) => f.id === note.folderId)?.name}
                      onSelect={() => setSelectedItemId(note.id)}
                      onRestore={() => void restoreItem(note.id)}
                      onPermDelete={() => void permanentDeleteItem(note.id)}
                    />
                  ))}
                </div>
              </div>
            )}

            {regularNotes.length > 0 && (
              <div>
                {pinnedNotes.length > 0 && (
                  <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
                    Notes
                  </div>
                )}
                <div className="space-y-1.5">
                  {regularNotes.map((note) => (
                    <NoteRow
                      key={note.id}
                      note={note}
                      selected={selectedItemId === note.id}
                      folderName={folders.find((f) => f.id === note.folderId)?.name}
                      onSelect={() => setSelectedItemId(note.id)}
                      onRestore={() => void restoreItem(note.id)}
                      onPermDelete={() => void permanentDeleteItem(note.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmEmptyTrash}
        title="Empty Recently Deleted?"
        description="All deleted notes and Recall items in Trash will be permanently removed. This cannot be undone."
        confirmLabel="Empty Trash"
        onConfirm={() => {
          setConfirmEmptyTrash(false);
          void emptyTrash();
        }}
        onCancel={() => setConfirmEmptyTrash(false)}
      />

      <ConfirmDialog
        open={pendingDeleteFolderId !== null}
        title="Delete Collection Folder?"
        description="The folder will be removed, while all notes and Recall items inside it remain safely accessible in All Notes and Recall."
        confirmLabel="Delete Folder"
        destructive={false}
        onConfirm={() => {
          if (pendingDeleteFolderId) void deleteFolder(pendingDeleteFolderId);
          setPendingDeleteFolderId(null);
        }}
        onCancel={() => setPendingDeleteFolderId(null)}
      />
    </div>
  );

  if (!splitLayout) {
    return listPane;
  }

  return (
    <div className="grid h-full grid-cols-1 md:grid-cols-[320px_1fr]">
      <div className="border-r border-fn-border min-h-0 overflow-hidden">{listPane}</div>
      <div className="min-h-0 overflow-hidden">
        {activeNote ? (
          <NoteEditorView
            note={activeNote}
            pageContext={pageContext}
            registerFlushHandler={registerFlushHandler}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-fn-textSecondary">
            <FileText className="h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium text-fn-text">
              Select a note or create a new one
            </p>
            <p className="mt-1 text-xs">Your notes are stored locally inside FloatNote.</p>
          </div>
        )}
      </div>
    </div>
  );
};

const NoteRow: React.FC<{
  note: ReturnType<typeof useFloatNoteStore.getState>['items'][number];
  selected: boolean;
  folderName?: string;
  onSelect: () => void;
  onRestore: () => void;
  onPermDelete: () => void;
}> = ({ note, selected, folderName, onSelect, onRestore, onPermDelete }) => {
  return (
    <div
      className={`group rounded-xl border p-2.5 transition-colors ${
        selected
          ? 'border-fn-accent bg-fn-accent/10'
          : 'border-fn-border bg-fn-bg hover:bg-fn-bgSecondary/70'
      }`}
    >
      <button type="button" onClick={onSelect} className="w-full text-left focus:outline-none">
        <div className="flex items-start justify-between gap-2">
          <span className="truncate text-[13px] font-semibold text-fn-text">
            {note.title || 'Untitled Note'}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {note.isPinned && <Pin className="h-3 w-3 text-fn-accent" />}
            {note.isFavorite && <Star className="h-3 w-3 fill-fn-accent text-fn-accent" />}
            <span className="text-[10px] text-fn-textSecondary">
              {formatRelativeDate(note.updatedAt)}
            </span>
          </div>
        </div>
        <p className="mt-1 line-clamp-2 text-xs text-fn-textSecondary">
          {truncateText(note.contentText || 'Empty note', 110)}
        </p>
        {(folderName || note.tags.length > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {folderName && (
              <span className="rounded bg-fn-bgSecondary px-1.5 py-0.5 text-[10px] font-medium text-fn-textSecondary">
                {folderName}
              </span>
            )}
            {note.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded bg-fn-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-fn-text"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </button>
      {note.deletedAt !== null && (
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
            Delete Forever
          </button>
        </div>
      )}
    </div>
  );
};
