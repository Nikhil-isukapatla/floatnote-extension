import type { FloatNoteBackupV1 } from '../types/backup';
import type {
  AllDataSnapshot,
  BackupStatsResult,
  CreateItemInput,
  RpcRequest,
  RpcResponse,
  UpdateItemInput,
} from '../types/messages';
import type {
  DraftRecord,
  Folder,
  MemoryItem,
  SerializedAttachment,
  StorageStats,
} from '../types/models';
import { createId } from '../utils/format';
import { isQuotaExceededError } from './db';
import { emitSyncPulse } from './preferences';
import { ConflictError, defaultRepository } from './repository';

export const CLIENT_ID = createId('client');

export class StorageClientError extends Error {
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function isExtensionOriginPage(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) return true;
  return window.location.protocol === 'chrome-extension:';
}

async function sendRpc<T>(request: RpcRequest): Promise<T> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    throw new StorageClientError('INTERNAL', 'Extension runtime unavailable.');
  }

  let response: RpcResponse<T> | undefined;
  try {
    response = (await chrome.runtime.sendMessage(request)) as RpcResponse<T>;
  } catch (err) {
    throw new StorageClientError(
      'INTERNAL',
      err instanceof Error ? err.message : 'Failed to communicate with FloatNote background.',
    );
  }

  if (!response) {
    throw new StorageClientError('INTERNAL', 'No response from FloatNote background worker.');
  }

  if (!response.ok) {
    if (response.error.code === 'CONFLICT' && response.error.details) {
      const details = response.error.details as {
        latestItem: MemoryItem;
        attemptedRevision: number;
      };
      throw new ConflictError(details.latestItem, details.attemptedRevision);
    }
    throw new StorageClientError(
      response.error.code,
      response.error.message,
      response.error.details,
    );
  }

  return response.data;
}

export const storageClient = {
  async listAllData(): Promise<AllDataSnapshot> {
    if (isExtensionOriginPage()) {
      return defaultRepository.listAllData();
    }
    return sendRpc<AllDataSnapshot>({ type: 'LIST_ALL_DATA' });
  },

  async createItem(input: CreateItemInput): Promise<MemoryItem> {
    if (isExtensionOriginPage()) {
      try {
        const item = await defaultRepository.createItem(input);
        await emitSyncPulse(CLIENT_ID, 'item', [item.id]);
        return item;
      } catch (err) {
        if (isQuotaExceededError(err)) {
          throw new StorageClientError('QUOTA_EXCEEDED', 'Browser storage quota exceeded.');
        }
        throw err;
      }
    }
    return sendRpc<MemoryItem>({ type: 'CREATE_ITEM', input, originClientId: CLIENT_ID });
  },

  async updateItem(input: UpdateItemInput): Promise<MemoryItem> {
    if (isExtensionOriginPage()) {
      try {
        const item = await defaultRepository.updateItem(input);
        await emitSyncPulse(CLIENT_ID, 'item', [item.id]);
        return item;
      } catch (err) {
        if (isQuotaExceededError(err)) {
          throw new StorageClientError('QUOTA_EXCEEDED', 'Browser storage quota exceeded.');
        }
        throw err;
      }
    }
    return sendRpc<MemoryItem>({ type: 'UPDATE_ITEM', input, originClientId: CLIENT_ID });
  },

  async softDeleteItem(id: string): Promise<MemoryItem> {
    if (isExtensionOriginPage()) {
      const item = await defaultRepository.softDeleteItem(id);
      await emitSyncPulse(CLIENT_ID, 'item', [id]);
      return item;
    }
    return sendRpc<MemoryItem>({ type: 'SOFT_DELETE_ITEM', id, originClientId: CLIENT_ID });
  },

  async restoreItem(id: string): Promise<MemoryItem> {
    if (isExtensionOriginPage()) {
      const item = await defaultRepository.restoreItem(id);
      await emitSyncPulse(CLIENT_ID, 'item', [id]);
      return item;
    }
    return sendRpc<MemoryItem>({ type: 'RESTORE_ITEM', id, originClientId: CLIENT_ID });
  },

  async permanentDeleteItem(id: string): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.permanentDeleteItem(id);
      await emitSyncPulse(CLIENT_ID, 'item', [id]);
      return;
    }
    await sendRpc<null>({ type: 'PERMANENT_DELETE_ITEM', id, originClientId: CLIENT_ID });
  },

  async emptyTrash(): Promise<number> {
    if (isExtensionOriginPage()) {
      const count = await defaultRepository.emptyTrash();
      await emitSyncPulse(CLIENT_ID, 'item');
      return count;
    }
    return sendRpc<number>({ type: 'EMPTY_TRASH', originClientId: CLIENT_ID });
  },

  async duplicateItem(id: string): Promise<MemoryItem> {
    if (isExtensionOriginPage()) {
      const item = await defaultRepository.duplicateItem(id);
      await emitSyncPulse(CLIENT_ID, 'item', [item.id]);
      return item;
    }
    return sendRpc<MemoryItem>({ type: 'DUPLICATE_ITEM', id, originClientId: CLIENT_ID });
  },

  async linkItems(sourceId: string, targetId: string): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.linkItems(sourceId, targetId);
      await emitSyncPulse(CLIENT_ID, 'item', [sourceId, targetId]);
      return;
    }
    await sendRpc<null>({ type: 'LINK_ITEMS', sourceId, targetId, originClientId: CLIENT_ID });
  },

  async unlinkItems(sourceId: string, targetId: string): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.unlinkItems(sourceId, targetId);
      await emitSyncPulse(CLIENT_ID, 'item', [sourceId, targetId]);
      return;
    }
    await sendRpc<null>({ type: 'UNLINK_ITEMS', sourceId, targetId, originClientId: CLIENT_ID });
  },

  async createFolder(name: string, color?: string): Promise<Folder> {
    if (isExtensionOriginPage()) {
      const folder = await defaultRepository.createFolder(name, color);
      await emitSyncPulse(CLIENT_ID, 'folder');
      return folder;
    }
    return sendRpc<Folder>({ type: 'CREATE_FOLDER', name, color, originClientId: CLIENT_ID });
  },

  async renameFolder(id: string, name: string): Promise<Folder> {
    if (isExtensionOriginPage()) {
      const folder = await defaultRepository.renameFolder(id, name);
      await emitSyncPulse(CLIENT_ID, 'folder');
      return folder;
    }
    return sendRpc<Folder>({ type: 'RENAME_FOLDER', id, name, originClientId: CLIENT_ID });
  },

  async deleteFolder(id: string): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.deleteFolder(id);
      await emitSyncPulse(CLIENT_ID, 'folder');
      return;
    }
    await sendRpc<null>({ type: 'DELETE_FOLDER', id, originClientId: CLIENT_ID });
  },

  async saveDraft(draft: DraftRecord): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.saveDraft(draft);
      return;
    }
    await sendRpc<null>({ type: 'SAVE_DRAFT', draft });
  },

  async getDraft(itemId: string): Promise<DraftRecord | undefined> {
    if (isExtensionOriginPage()) {
      return defaultRepository.getDraft(itemId);
    }
    return sendRpc<DraftRecord | undefined>({ type: 'GET_DRAFT', itemId });
  },

  async deleteDraft(itemId: string): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.deleteDraft(itemId);
      return;
    }
    await sendRpc<null>({ type: 'DELETE_DRAFT', itemId });
  },

  async saveAttachment(
    attachment: Omit<SerializedAttachment, 'id' | 'createdAt'>,
  ): Promise<SerializedAttachment> {
    if (isExtensionOriginPage()) {
      try {
        return await defaultRepository.saveAttachment(attachment);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          throw new StorageClientError(
            'QUOTA_EXCEEDED',
            'Storage quota exceeded while saving image.',
          );
        }
        throw err;
      }
    }
    return sendRpc<SerializedAttachment>({ type: 'SAVE_ATTACHMENT', attachment });
  },

  async getAttachment(id: string): Promise<SerializedAttachment | undefined> {
    if (isExtensionOriginPage()) {
      return defaultRepository.getAttachmentSerialized(id);
    }
    return sendRpc<SerializedAttachment | undefined>({ type: 'GET_ATTACHMENT', id });
  },

  async addSearchHistory(query: string): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.addSearchHistory(query);
      return;
    }
    await sendRpc<null>({ type: 'ADD_SEARCH_HISTORY', query });
  },

  async clearSearchHistory(): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.clearSearchHistory();
      return;
    }
    await sendRpc<null>({ type: 'CLEAR_SEARCH_HISTORY' });
  },

  async getStorageStats(): Promise<StorageStats> {
    if (isExtensionOriginPage()) {
      return defaultRepository.getStorageStats();
    }
    return sendRpc<StorageStats>({ type: 'GET_STORAGE_STATS' });
  },

  async captureVisibleTab(): Promise<string> {
    if (
      typeof chrome !== 'undefined' &&
      chrome.tabs?.captureVisibleTab &&
      isExtensionOriginPage()
    ) {
      return new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab({ format: 'png' }, (dataUrl) => {
          if (chrome.runtime.lastError || !dataUrl) {
            reject(
              new StorageClientError(
                'PERMISSION_DENIED',
                chrome.runtime.lastError?.message ||
                  'Unable to capture screenshot on this page. Try using the FloatNote toolbar icon or granting site permission.',
              ),
            );
            return;
          }
          resolve(dataUrl);
        });
      });
    }
    return sendRpc<string>({ type: 'CAPTURE_VISIBLE_TAB' });
  },

  async exportBackup(): Promise<FloatNoteBackupV1> {
    if (isExtensionOriginPage()) {
      return defaultRepository.exportBackup();
    }
    return sendRpc<FloatNoteBackupV1>({ type: 'EXPORT_BACKUP' });
  },

  async importBackup(
    payload: unknown,
    mode: 'skip' | 'duplicate' | 'overwrite',
  ): Promise<BackupStatsResult> {
    if (isExtensionOriginPage()) {
      const result = await defaultRepository.importBackup(payload, mode);
      await emitSyncPulse(CLIENT_ID, 'import');
      return result;
    }
    return sendRpc<BackupStatsResult>({ type: 'IMPORT_BACKUP', payload, mode });
  },

  async deleteAllData(): Promise<void> {
    if (isExtensionOriginPage()) {
      await defaultRepository.deleteAllData();
      await emitSyncPulse(CLIENT_ID, 'reset');
      return;
    }
    await sendRpc<null>({ type: 'DELETE_ALL_DATA', originClientId: CLIENT_ID });
  },

  async openWorkspace(itemId?: string): Promise<void> {
    if (
      typeof chrome !== 'undefined' &&
      typeof chrome.tabs?.create === 'function' &&
      typeof chrome.runtime?.getURL === 'function'
    ) {
      const url = chrome.runtime.getURL(
        itemId ? `workspace.html?item=${encodeURIComponent(itemId)}` : 'workspace.html',
      );
      await chrome.tabs.create({ url });
      return;
    }
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
      await sendRpc<null>({ type: 'OPEN_WORKSPACE', itemId });
    }
  },

  async openOptions(): Promise<void> {
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.openOptionsPage === 'function') {
      await chrome.runtime.openOptionsPage();
      return;
    }
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
      await sendRpc<null>({ type: 'OPEN_OPTIONS' });
    }
  },
};
