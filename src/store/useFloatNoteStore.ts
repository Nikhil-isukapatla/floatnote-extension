import { create } from 'zustand';
import { DEFAULT_PREFERENCES, SUGGESTED_COLLECTIONS } from '../shared/constants/defaults';
import { CLIENT_ID, storageClient, StorageClientError } from '../shared/storage/client';
import {
  getPreferences,
  resetPreferences as resetPrefsStorage,
  savePreferences,
  subscribeStorageChanges,
} from '../shared/storage/preferences';
import { ConflictError } from '../shared/storage/repository';
import type { CreateItemInput } from '../shared/types/messages';
import type {
  DraftRecord,
  Folder,
  MemoryItem,
  NavTab,
  NotesFilterView,
  RecallFilterView,
  SaveStatus,
  SearchHistoryEntry,
} from '../shared/types/models';
import type { Preferences } from '../shared/types/preferences';

export interface CaptureModalState {
  mode: 'text' | 'link' | 'image' | 'screenshot' | 'code';
  initialText?: string;
  initialImageDataUrl?: string;
  initialRemoteImageUrl?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  targetNoteId?: string;
}

export interface ConflictState {
  itemId: string;
  localPatch: Partial<MemoryItem>;
  latestItem: MemoryItem;
}

export interface ToastState {
  id: number;
  text: string;
  variant: 'info' | 'success' | 'error';
  actionItemId?: string;
}

interface FloatNoteState {
  initialized: boolean;
  loading: boolean;
  errorMessage: string | null;
  items: MemoryItem[];
  folders: Folder[];
  searchHistory: SearchHistoryEntry[];
  drafts: DraftRecord[];
  preferences: Preferences;
  activeTab: NavTab;
  selectedItemId: string | null;
  notesFilter: NotesFilterView;
  recallFilter: RecallFilterView;
  searchQuery: string;
  saveStatus: SaveStatus;
  conflictState: ConflictState | null;
  toast: ToastState | null;
  captureModal: CaptureModalState | null;

  hydrate: () => Promise<void>;
  refreshFromStorage: () => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  setSelectedItemId: (id: string | null) => void;
  setNotesFilter: (filter: NotesFilterView) => void;
  setRecallFilter: (filter: RecallFilterView) => void;
  setSearchQuery: (query: string) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setCaptureModal: (modal: CaptureModalState | null) => void;
  clearError: () => void;
  showToast: (text: string, variant?: ToastState['variant'], actionItemId?: string) => void;
  dismissToast: () => void;

  createNote: (partial?: Partial<CreateItemInput>) => Promise<MemoryItem | null>;
  createRecallItem: (input: CreateItemInput) => Promise<MemoryItem | null>;
  updateItem: (
    id: string,
    expectedRevision: number,
    patch: Partial<MemoryItem>,
    force?: boolean,
  ) => Promise<MemoryItem | null>;
  resolveConflict: (strategy: 'keep-mine' | 'use-latest' | 'save-both') => Promise<void>;
  softDeleteItem: (id: string) => Promise<void>;
  restoreItem: (id: string) => Promise<void>;
  permanentDeleteItem: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  duplicateItem: (id: string) => Promise<MemoryItem | null>;
  togglePin: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  toggleArchive: (id: string) => Promise<void>;
  linkItems: (sourceId: string, targetId: string) => Promise<void>;
  unlinkItems: (sourceId: string, targetId: string) => Promise<void>;

  createFolder: (name: string, color?: string) => Promise<Folder | null>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  createSuggestedCollections: () => Promise<void>;

  saveDraft: (draft: DraftRecord) => Promise<void>;
  deleteDraft: (itemId: string) => Promise<void>;

  recordSearch: (query: string) => Promise<void>;
  clearSearchHistory: () => Promise<void>;

  updatePreferences: (patch: Partial<Preferences>) => Promise<void>;
  resetPreferences: () => Promise<void>;
  deleteAllData: () => Promise<void>;
}

let unsubscribeStorage: (() => void) | null = null;
let toastSeq = 0;

export const useFloatNoteStore = create<FloatNoteState>((set, get) => ({
  initialized: false,
  loading: false,
  errorMessage: null,
  items: [],
  folders: [],
  searchHistory: [],
  drafts: [],
  preferences: DEFAULT_PREFERENCES,
  activeTab: 'home',
  selectedItemId: null,
  notesFilter: 'all',
  recallFilter: 'all',
  searchQuery: '',
  saveStatus: 'idle',
  conflictState: null,
  toast: null,
  captureModal: null,

  async hydrate() {
    if (get().loading) return;
    set({ loading: true, errorMessage: null });
    try {
      const [snapshot, prefs] = await Promise.all([storageClient.listAllData(), getPreferences()]);
      set({
        initialized: true,
        loading: false,
        items: snapshot.items,
        folders: snapshot.folders,
        searchHistory: snapshot.searchHistory,
        drafts: snapshot.drafts,
        preferences: prefs,
      });

      if (!unsubscribeStorage) {
        unsubscribeStorage = subscribeStorageChanges({
          onPreferencesChanged: (nextPrefs) => {
            set({ preferences: nextPrefs });
          },
          onSyncPulse: (pulse) => {
            if (pulse.originClientId === CLIENT_ID) return;
            void get().refreshFromStorage();
          },
        });
      }
    } catch (err) {
      set({
        initialized: true,
        loading: false,
        errorMessage: err instanceof Error ? err.message : 'Failed to load FloatNote data.',
      });
    }
  },

  async refreshFromStorage() {
    try {
      const snapshot = await storageClient.listAllData();
      set({
        items: snapshot.items,
        folders: snapshot.folders,
        searchHistory: snapshot.searchHistory,
        drafts: snapshot.drafts,
      });
    } catch {
      // Keep current state intact on transient sync error
    }
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedItemId: (selectedItemId) => set({ selectedItemId, conflictState: null }),
  setNotesFilter: (notesFilter) => set({ notesFilter }),
  setRecallFilter: (recallFilter) => set({ recallFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),
  setCaptureModal: (captureModal) => set({ captureModal }),
  clearError: () => set({ errorMessage: null }),

  showToast: (text, variant = 'info', actionItemId) => {
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, text, variant, actionItemId } });
    setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3600);
  },

  dismissToast: () => set({ toast: null }),

  async createNote(partial = {}) {
    try {
      const created = await storageClient.createItem({
        kind: 'note',
        title: partial.title ?? '',
        titleManual: partial.titleManual ?? false,
        contentHtml: partial.contentHtml ?? '<p></p>',
        contentText: partial.contentText ?? '',
        folderId: partial.folderId ?? null,
        tags: partial.tags ?? [],
        isPinned: partial.isPinned ?? false,
        isFavorite: partial.isFavorite ?? false,
        isArchived: false,
        source: partial.source,
        attachmentIds: partial.attachmentIds ?? [],
        linkedItemIds: partial.linkedItemIds ?? [],
      });
      set((state) => ({
        items: [created, ...state.items],
        selectedItemId: created.id,
        activeTab: 'notes',
        saveStatus: 'saved',
      }));
      return created;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create note.';
      set({ errorMessage: msg });
      get().showToast(msg, 'error');
      return null;
    }
  },

  async createRecallItem(input) {
    try {
      const created = await storageClient.createItem(input);
      set((state) => ({
        items: [created, ...state.items],
      }));
      return created;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save item to Recall.';
      set({ errorMessage: msg });
      get().showToast(msg, 'error');
      return null;
    }
  },

  async updateItem(id, expectedRevision, patch, force = false) {
    set({ saveStatus: 'saving' });
    try {
      const updated = await storageClient.updateItem({
        id,
        expectedRevision,
        patch,
        force,
      });
      set((state) => ({
        items: state.items.map((item) => (item.id === id ? updated : item)),
        drafts: state.drafts.filter((d) => d.itemId !== id),
        saveStatus: 'saved',
        conflictState: state.conflictState?.itemId === id ? null : state.conflictState,
      }));
      return updated;
    } catch (err) {
      if (err instanceof ConflictError) {
        set((state) => ({
          saveStatus: 'conflict',
          items: state.items.map((item) => (item.id === id ? err.latestItem : item)),
          conflictState: {
            itemId: id,
            localPatch: patch,
            latestItem: err.latestItem,
          },
        }));
        return null;
      }
      const msg =
        err instanceof StorageClientError && err.code === 'QUOTA_EXCEEDED'
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Save failed.';
      set({ saveStatus: 'error', errorMessage: msg });
      return null;
    }
  },

  async resolveConflict(strategy) {
    const conflict = get().conflictState;
    if (!conflict) return;

    if (strategy === 'use-latest') {
      set((state) => ({
        items: state.items.map((i) => (i.id === conflict.itemId ? conflict.latestItem : i)),
        conflictState: null,
        saveStatus: 'saved',
      }));
      await storageClient.deleteDraft(conflict.itemId);
      get().showToast('Loaded latest saved version', 'info');
      return;
    }

    if (strategy === 'keep-mine') {
      const updated = await get().updateItem(
        conflict.itemId,
        conflict.latestItem.revision,
        conflict.localPatch,
        true,
      );
      if (updated) {
        get().showToast('Kept your edits', 'success');
      }
      return;
    }

    // save-both: keep latest and create a separate copy with local edits
    const base = conflict.latestItem;
    const copy = await storageClient.createItem({
      kind: base.kind,
      recallType: base.recallType,
      title: `${conflict.localPatch.title ?? base.title} (Conflict Copy)`,
      titleManual: true,
      contentHtml: conflict.localPatch.contentHtml ?? base.contentHtml,
      contentText: conflict.localPatch.contentText ?? base.contentText,
      folderId: base.folderId,
      tags: [...base.tags],
      isPinned: false,
      isFavorite: base.isFavorite,
      isArchived: false,
      source: base.source,
      attachmentIds: [...base.attachmentIds],
      linkedItemIds: [...base.linkedItemIds],
    });
    await storageClient.deleteDraft(conflict.itemId);
    set((state) => ({
      items: [copy, ...state.items],
      selectedItemId: copy.id,
      conflictState: null,
      saveStatus: 'saved',
    }));
    get().showToast('Saved your edits as a separate copy', 'success');
  },

  async softDeleteItem(id) {
    try {
      const updated = await storageClient.softDeleteItem(id);
      set((state) => ({
        items: state.items.map((i) => (i.id === id ? updated : i)),
        selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
      }));
      get().showToast('Moved to Recently Deleted', 'info');
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  },

  async restoreItem(id) {
    try {
      const updated = await storageClient.restoreItem(id);
      set((state) => ({
        items: state.items.map((i) => (i.id === id ? updated : i)),
      }));
      get().showToast('Restored item', 'success');
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Restore failed', 'error');
    }
  },

  async permanentDeleteItem(id) {
    try {
      await storageClient.permanentDeleteItem(id);
      set((state) => ({
        items: state.items.filter((i) => i.id !== id),
        selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
      }));
      get().showToast('Permanently deleted', 'info');
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Permanent delete failed', 'error');
    }
  },

  async emptyTrash() {
    try {
      const count = await storageClient.emptyTrash();
      set((state) => ({
        items: state.items.filter((i) => i.deletedAt === null),
        selectedItemId: null,
      }));
      get().showToast(`Permanently removed ${count} item(s)`, 'info');
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Failed to empty trash', 'error');
    }
  },

  async duplicateItem(id) {
    try {
      const copy = await storageClient.duplicateItem(id);
      set((state) => ({
        items: [copy, ...state.items],
        selectedItemId: copy.id,
      }));
      get().showToast('Duplicated item', 'success');
      return copy;
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Duplicate failed', 'error');
      return null;
    }
  },

  async togglePin(id) {
    const target = get().items.find((i) => i.id === id);
    if (!target) return;
    await get().updateItem(id, target.revision, { isPinned: !target.isPinned }, true);
  },

  async toggleFavorite(id) {
    const target = get().items.find((i) => i.id === id);
    if (!target) return;
    await get().updateItem(id, target.revision, { isFavorite: !target.isFavorite }, true);
  },

  async toggleArchive(id) {
    const target = get().items.find((i) => i.id === id);
    if (!target) return;
    const nextArchived = !target.isArchived;
    await get().updateItem(
      id,
      target.revision,
      { isArchived: nextArchived, isPinned: nextArchived ? false : target.isPinned },
      true,
    );
    get().showToast(nextArchived ? 'Archived' : 'Unarchived', 'info');
  },

  async linkItems(sourceId, targetId) {
    await storageClient.linkItems(sourceId, targetId);
    await get().refreshFromStorage();
    get().showToast('Linked items', 'success');
  },

  async unlinkItems(sourceId, targetId) {
    await storageClient.unlinkItems(sourceId, targetId);
    await get().refreshFromStorage();
    get().showToast('Removed link', 'info');
  },

  async createFolder(name, color) {
    try {
      const folder = await storageClient.createFolder(name, color);
      set((state) => {
        const exists = state.folders.some((f) => f.id === folder.id);
        return {
          folders: exists ? state.folders : [...state.folders, folder],
        };
      });
      return folder;
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Could not create folder', 'error');
      return null;
    }
  },

  async renameFolder(id, name) {
    try {
      const folder = await storageClient.renameFolder(id, name);
      set((state) => ({
        folders: state.folders.map((f) => (f.id === id ? folder : f)),
      }));
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Rename failed', 'error');
    }
  },

  async deleteFolder(id) {
    try {
      await storageClient.deleteFolder(id);
      set((state) => ({
        folders: state.folders.filter((f) => f.id !== id),
        items: state.items.map((item) =>
          item.folderId === id ? { ...item, folderId: null } : item,
        ),
        notesFilter:
          typeof state.notesFilter === 'object' &&
          'folderId' in state.notesFilter &&
          state.notesFilter.folderId === id
            ? 'all'
            : state.notesFilter,
      }));
      get().showToast('Folder deleted (items kept in All Notes / Recall)', 'info');
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Could not delete folder', 'error');
    }
  },

  async createSuggestedCollections() {
    for (const preset of SUGGESTED_COLLECTIONS) {
      await get().createFolder(preset.name, preset.color);
    }
    get().showToast('Created starter collections', 'success');
  },

  async saveDraft(draft) {
    await storageClient.saveDraft(draft);
    set((state) => {
      const others = state.drafts.filter((d) => d.itemId !== draft.itemId);
      return { drafts: [...others, draft] };
    });
  },

  async deleteDraft(itemId) {
    await storageClient.deleteDraft(itemId);
    set((state) => ({
      drafts: state.drafts.filter((d) => d.itemId !== itemId),
    }));
  },

  async recordSearch(query) {
    await storageClient.addSearchHistory(query);
    const snapshot = await storageClient.listAllData();
    set({ searchHistory: snapshot.searchHistory });
  },

  async clearSearchHistory() {
    await storageClient.clearSearchHistory();
    set({ searchHistory: [] });
  },

  async updatePreferences(patch) {
    const next = await savePreferences(patch);
    set({ preferences: next });
  },

  async resetPreferences() {
    const defaults = await resetPrefsStorage();
    set({ preferences: defaults });
    get().showToast('Preferences reset to defaults', 'info');
  },

  async deleteAllData() {
    await storageClient.deleteAllData();
    set({
      items: [],
      folders: [],
      searchHistory: [],
      drafts: [],
      selectedItemId: null,
      conflictState: null,
      saveStatus: 'idle',
    });
    get().showToast('All stored FloatNote & Recall data deleted', 'info');
  },
}));
