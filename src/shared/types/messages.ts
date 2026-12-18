import type {
  DraftRecord,
  Folder,
  MemoryItem,
  SearchHistoryEntry,
  SerializedAttachment,
  StorageStats,
} from './models';

export type CreateItemInput = Omit<
  MemoryItem,
  'id' | 'createdAt' | 'updatedAt' | 'revision' | 'deletedAt'
> & {
  id?: string;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number | null;
};

export interface UpdateItemInput {
  id: string;
  expectedRevision: number;
  patch: Partial<Omit<MemoryItem, 'id' | 'createdAt' | 'revision'>>;
  force?: boolean;
}

export type RpcRequest =
  | { type: 'PING' }
  | { type: 'LIST_ALL_DATA' }
  | { type: 'GET_ITEM'; id: string }
  | { type: 'CREATE_ITEM'; input: CreateItemInput; originClientId: string }
  | { type: 'UPDATE_ITEM'; input: UpdateItemInput; originClientId: string }
  | { type: 'SOFT_DELETE_ITEM'; id: string; originClientId: string }
  | { type: 'RESTORE_ITEM'; id: string; originClientId: string }
  | { type: 'PERMANENT_DELETE_ITEM'; id: string; originClientId: string }
  | { type: 'EMPTY_TRASH'; originClientId: string }
  | { type: 'DUPLICATE_ITEM'; id: string; originClientId: string }
  | { type: 'LINK_ITEMS'; sourceId: string; targetId: string; originClientId: string }
  | { type: 'UNLINK_ITEMS'; sourceId: string; targetId: string; originClientId: string }
  | { type: 'CREATE_FOLDER'; name: string; color?: string; originClientId: string }
  | { type: 'RENAME_FOLDER'; id: string; name: string; originClientId: string }
  | { type: 'DELETE_FOLDER'; id: string; originClientId: string }
  | { type: 'SAVE_DRAFT'; draft: DraftRecord }
  | { type: 'GET_DRAFT'; itemId: string }
  | { type: 'DELETE_DRAFT'; itemId: string }
  | { type: 'SAVE_ATTACHMENT'; attachment: Omit<SerializedAttachment, 'id' | 'createdAt'> }
  | { type: 'GET_ATTACHMENT'; id: string }
  | { type: 'ADD_SEARCH_HISTORY'; query: string }
  | { type: 'CLEAR_SEARCH_HISTORY' }
  | { type: 'GET_STORAGE_STATS' }
  | { type: 'CAPTURE_VISIBLE_TAB' }
  | { type: 'EXPORT_BACKUP' }
  | { type: 'IMPORT_BACKUP'; payload: unknown; mode: 'skip' | 'duplicate' | 'overwrite' }
  | { type: 'DELETE_ALL_DATA'; originClientId: string }
  | { type: 'OPEN_WORKSPACE'; itemId?: string }
  | { type: 'OPEN_OPTIONS' };

export type RpcResponse<T = unknown> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code:
          | 'VALIDATION'
          | 'NOT_FOUND'
          | 'CONFLICT'
          | 'QUOTA_EXCEEDED'
          | 'PERMISSION_DENIED'
          | 'INTERNAL';
        message: string;
        details?: unknown;
      };
    };

export interface AllDataSnapshot {
  items: MemoryItem[];
  folders: Folder[];
  searchHistory: SearchHistoryEntry[];
  drafts: DraftRecord[];
}

export interface BackupStatsResult {
  importedItems: number;
  skippedItems: number;
  duplicatedItems: number;
  importedFolders: number;
  importedAttachments: number;
}

export type BackgroundToTabEvent =
  | { type: 'TOGGLE_PANEL' }
  | { type: 'OPEN_NEW_NOTE' }
  | { type: 'CAPTURE_SELECTION_TRIGGER' }
  | {
      type: 'SHOW_CAPTURE_TOAST';
      message: string;
      itemId?: string;
      kind: 'note' | 'recall';
    }
  | {
      type: 'OPEN_CAPTURE_MODAL';
      mode: 'text' | 'link' | 'image' | 'code';
      selectedText?: string;
      imageUrl?: string;
      sourceTitle: string;
      sourceUrl: string;
    };

export type StorageStatsResponse = StorageStats;
