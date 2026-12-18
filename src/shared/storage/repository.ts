import { BACKUP_FORMAT_VERSION, type FloatNoteBackupV1 } from '../types/backup';
import type {
  AllDataSnapshot,
  BackupStatsResult,
  CreateItemInput,
  UpdateItemInput,
} from '../types/messages';
import type {
  AttachmentRecord,
  DraftRecord,
  Folder,
  MemoryItem,
  SerializedAttachment,
  StorageStats,
} from '../types/models';
import {
  blobToDataUrl,
  computeSimpleChecksum,
  dataUrlToBlob,
  validateBackupPayload,
} from '../utils/export';
import { createId } from '../utils/format';
import {
  deriveTitleFromContent,
  extractDomain,
  htmlToPlainText,
  isSafeImageSrc,
  isSafeUrl,
  sanitizeHtml,
} from '../utils/sanitize';
import { ensureDbReady, type FloatNoteDatabase, getDb } from './db';

export class ConflictError extends Error {
  readonly code = 'CONFLICT' as const;
  readonly latestItem: MemoryItem;
  readonly attemptedRevision: number;

  constructor(latestItem: MemoryItem, attemptedRevision: number) {
    super(`Revision conflict on item ${latestItem.id}`);
    this.latestItem = latestItem;
    this.attemptedRevision = attemptedRevision;
  }
}

export class NotFoundError extends Error {
  readonly code = 'NOT_FOUND' as const;
  constructor(message: string) {
    super(message);
  }
}

export class ValidationError extends Error {
  readonly code = 'VALIDATION' as const;
  constructor(message: string) {
    super(message);
  }
}

function normalizeTags(tags: string[] | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const tag of tags) {
    const trimmed = tag.trim().replace(/^#+/, '').slice(0, 40);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function sanitizeSource(
  source: MemoryItem['source'] | undefined,
): MemoryItem['source'] | undefined {
  if (!source || !source.url || !isSafeUrl(source.url, false)) {
    return undefined;
  }
  return {
    url: source.url.trim(),
    title: (source.title || source.url).trim().slice(0, 300),
    domain: source.domain || extractDomain(source.url),
    capturedAt: source.capturedAt || Date.now(),
  };
}

export class FloatNoteRepository {
  private readonly dbProvider: () => Promise<FloatNoteDatabase>;

  constructor(db?: FloatNoteDatabase) {
    this.dbProvider = async () => ensureDbReady(db ?? getDb());
  }

  async listAllData(): Promise<AllDataSnapshot> {
    const db = await this.dbProvider();
    const [items, folders, searchHistory, drafts] = await Promise.all([
      db.items.toArray(),
      db.folders.orderBy('sortOrder').toArray(),
      db.searchHistory.orderBy('searchedAt').reverse().limit(12).toArray(),
      db.drafts.toArray(),
    ]);
    return { items, folders, searchHistory, drafts };
  }

  async getItem(id: string): Promise<MemoryItem | undefined> {
    const db = await this.dbProvider();
    return db.items.get(id);
  }

  async createItem(input: CreateItemInput): Promise<MemoryItem> {
    const db = await this.dbProvider();
    const now = Date.now();
    const sanitizedHtml = sanitizeHtml(input.contentHtml || '');
    const plainText = input.contentText || htmlToPlainText(sanitizedHtml);
    const titleManual = Boolean(input.titleManual && input.title.trim().length > 0);
    const fallbackTitle =
      input.kind === 'note'
        ? 'Untitled Note'
        : input.recallType === 'link'
          ? input.source?.title || 'Saved Link'
          : input.recallType === 'code'
            ? 'Code Snippet'
            : input.recallType === 'screenshot'
              ? 'Screenshot'
              : input.recallType === 'image'
                ? 'Saved Image'
                : 'Saved Snippet';

    const title = titleManual
      ? input.title.trim()
      : input.title.trim() || deriveTitleFromContent(plainText, fallbackTitle);

    const item: MemoryItem = {
      id: input.id || createId(input.kind === 'note' ? 'note' : 'rec'),
      kind: input.kind,
      recallType: input.kind === 'recall' ? (input.recallType ?? 'text') : undefined,
      title,
      titleManual,
      contentHtml: sanitizedHtml,
      contentText: plainText,
      codeLanguage: input.codeLanguage,
      caption: input.caption?.trim() || undefined,
      personalComment: input.personalComment?.trim() || undefined,
      folderId: input.folderId ?? null,
      tags: normalizeTags(input.tags),
      isPinned: Boolean(input.isPinned),
      isFavorite: Boolean(input.isFavorite),
      isArchived: Boolean(input.isArchived),
      deletedAt: input.deletedAt ?? null,
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? now,
      revision: 1,
      source: sanitizeSource(input.source),
      attachmentIds: Array.isArray(input.attachmentIds) ? [...new Set(input.attachmentIds)] : [],
      remoteImageUrl:
        input.remoteImageUrl && isSafeImageSrc(input.remoteImageUrl)
          ? input.remoteImageUrl
          : undefined,
      linkedItemIds: Array.isArray(input.linkedItemIds) ? [...new Set(input.linkedItemIds)] : [],
    };

    await db.items.put(item);
    return item;
  }

  async updateItem(input: UpdateItemInput): Promise<MemoryItem> {
    const db = await this.dbProvider();
    return db.transaction('rw', db.items, db.drafts, async () => {
      const existing = await db.items.get(input.id);
      if (!existing) {
        throw new NotFoundError(`Item ${input.id} not found`);
      }

      if (!input.force && existing.revision !== input.expectedRevision) {
        throw new ConflictError(existing, input.expectedRevision);
      }

      const patch = input.patch;
      const nextHtml =
        patch.contentHtml !== undefined ? sanitizeHtml(patch.contentHtml) : existing.contentHtml;
      const nextText =
        patch.contentText !== undefined
          ? patch.contentText
          : patch.contentHtml !== undefined
            ? htmlToPlainText(nextHtml)
            : existing.contentText;

      const nextTitleManual =
        patch.titleManual !== undefined ? patch.titleManual : existing.titleManual;

      let nextTitle = patch.title !== undefined ? patch.title : existing.title;
      if (existing.kind === 'note' && !nextTitleManual) {
        nextTitle = deriveTitleFromContent(nextText, 'Untitled Note');
      } else if (patch.title !== undefined) {
        nextTitle = patch.title.trim() || 'Untitled';
      }

      const updated: MemoryItem = {
        ...existing,
        ...patch,
        title: nextTitle,
        titleManual: nextTitleManual,
        contentHtml: nextHtml,
        contentText: nextText,
        tags: patch.tags !== undefined ? normalizeTags(patch.tags) : existing.tags,
        source: patch.source !== undefined ? sanitizeSource(patch.source) : existing.source,
        attachmentIds:
          patch.attachmentIds !== undefined
            ? [...new Set(patch.attachmentIds)]
            : existing.attachmentIds,
        linkedItemIds:
          patch.linkedItemIds !== undefined
            ? [...new Set(patch.linkedItemIds)]
            : existing.linkedItemIds,
        updatedAt: Date.now(),
        revision: existing.revision + 1,
      };

      await db.items.put(updated);
      await db.drafts.delete(existing.id);
      return updated;
    });
  }

  async softDeleteItem(id: string): Promise<MemoryItem> {
    const db = await this.dbProvider();
    const existing = await db.items.get(id);
    if (!existing) throw new NotFoundError(`Item ${id} not found`);
    return this.updateItem({
      id,
      expectedRevision: existing.revision,
      force: true,
      patch: {
        deletedAt: Date.now(),
        isPinned: false,
      },
    });
  }

  async restoreItem(id: string): Promise<MemoryItem> {
    const db = await this.dbProvider();
    const existing = await db.items.get(id);
    if (!existing) throw new NotFoundError(`Item ${id} not found`);
    return this.updateItem({
      id,
      expectedRevision: existing.revision,
      force: true,
      patch: {
        deletedAt: null,
      },
    });
  }

  async permanentDeleteItem(id: string): Promise<void> {
    const db = await this.dbProvider();
    await db.transaction('rw', db.items, db.attachments, db.drafts, async () => {
      const target = await db.items.get(id);
      if (!target) return;

      // Remove reverse links from linked items
      for (const linkedId of target.linkedItemIds) {
        const linked = await db.items.get(linkedId);
        if (linked) {
          await db.items.put({
            ...linked,
            linkedItemIds: linked.linkedItemIds.filter((x) => x !== id),
            revision: linked.revision + 1,
          });
        }
      }

      await db.items.delete(id);
      await db.drafts.delete(id);
    });
    await this.cleanupOrphanedAttachments();
  }

  async emptyTrash(): Promise<number> {
    const db = await this.dbProvider();
    const deletedItems = await db.items.filter((i) => i.deletedAt !== null).toArray();
    for (const item of deletedItems) {
      await this.permanentDeleteItem(item.id);
    }
    return deletedItems.length;
  }

  async duplicateItem(id: string): Promise<MemoryItem> {
    const db = await this.dbProvider();
    const existing = await db.items.get(id);
    if (!existing) throw new NotFoundError(`Item ${id} not found`);

    return this.createItem({
      kind: existing.kind,
      recallType: existing.recallType,
      title: `${existing.title} (Copy)`,
      titleManual: true,
      contentHtml: existing.contentHtml,
      contentText: existing.contentText,
      codeLanguage: existing.codeLanguage,
      caption: existing.caption,
      personalComment: existing.personalComment,
      folderId: existing.folderId,
      tags: [...existing.tags],
      isPinned: false,
      isFavorite: existing.isFavorite,
      isArchived: false,
      source: existing.source ? { ...existing.source } : undefined,
      attachmentIds: [...existing.attachmentIds],
      remoteImageUrl: existing.remoteImageUrl,
      linkedItemIds: [...existing.linkedItemIds],
    });
  }

  async linkItems(sourceId: string, targetId: string): Promise<void> {
    if (sourceId === targetId) return;
    const db = await this.dbProvider();
    await db.transaction('rw', db.items, async () => {
      const [source, target] = await Promise.all([db.items.get(sourceId), db.items.get(targetId)]);
      if (!source || !target) throw new NotFoundError('Cannot link missing item');

      if (!source.linkedItemIds.includes(targetId)) {
        await db.items.put({
          ...source,
          linkedItemIds: [...source.linkedItemIds, targetId],
          updatedAt: Date.now(),
          revision: source.revision + 1,
        });
      }
      if (!target.linkedItemIds.includes(sourceId)) {
        await db.items.put({
          ...target,
          linkedItemIds: [...target.linkedItemIds, sourceId],
          updatedAt: Date.now(),
          revision: target.revision + 1,
        });
      }
    });
  }

  async unlinkItems(sourceId: string, targetId: string): Promise<void> {
    const db = await this.dbProvider();
    await db.transaction('rw', db.items, async () => {
      const [source, target] = await Promise.all([db.items.get(sourceId), db.items.get(targetId)]);
      if (source) {
        await db.items.put({
          ...source,
          linkedItemIds: source.linkedItemIds.filter((id) => id !== targetId),
          updatedAt: Date.now(),
          revision: source.revision + 1,
        });
      }
      if (target) {
        await db.items.put({
          ...target,
          linkedItemIds: target.linkedItemIds.filter((id) => id !== sourceId),
          updatedAt: Date.now(),
          revision: target.revision + 1,
        });
      }
    });
  }

  async createFolder(name: string, color?: string): Promise<Folder> {
    const trimmed = name.trim();
    if (!trimmed) throw new ValidationError('Folder name cannot be empty.');
    const db = await this.dbProvider();
    const existing = await db.folders.toArray();
    const duplicate = existing.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) return duplicate;

    const now = Date.now();
    const folder: Folder = {
      id: createId('fld'),
      name: trimmed.slice(0, 60),
      color,
      sortOrder: existing.length,
      createdAt: now,
      updatedAt: now,
    };
    await db.folders.put(folder);
    return folder;
  }

  async renameFolder(id: string, name: string): Promise<Folder> {
    const trimmed = name.trim();
    if (!trimmed) throw new ValidationError('Folder name cannot be empty.');
    const db = await this.dbProvider();
    const folder = await db.folders.get(id);
    if (!folder) throw new NotFoundError(`Folder ${id} not found`);
    const updated: Folder = {
      ...folder,
      name: trimmed.slice(0, 60),
      updatedAt: Date.now(),
    };
    await db.folders.put(updated);
    return updated;
  }

  async deleteFolder(id: string): Promise<void> {
    const db = await this.dbProvider();
    await db.transaction('rw', db.folders, db.items, async () => {
      await db.items
        .where('folderId')
        .equals(id)
        .modify((item) => {
          item.folderId = null;
          item.updatedAt = Date.now();
          item.revision += 1;
        });
      await db.folders.delete(id);
    });
  }

  async saveDraft(draft: DraftRecord): Promise<void> {
    const db = await this.dbProvider();
    await db.drafts.put({
      ...draft,
      contentHtml: sanitizeHtml(draft.contentHtml),
      updatedAt: Date.now(),
    });
  }

  async getDraft(itemId: string): Promise<DraftRecord | undefined> {
    const db = await this.dbProvider();
    return db.drafts.get(itemId);
  }

  async deleteDraft(itemId: string): Promise<void> {
    const db = await this.dbProvider();
    await db.drafts.delete(itemId);
  }

  async saveAttachment(
    input: Omit<SerializedAttachment, 'id' | 'createdAt'>,
  ): Promise<SerializedAttachment> {
    if (!isSafeImageSrc(input.dataUrl)) {
      throw new ValidationError('Only valid PNG, JPEG, GIF, or WebP images are supported.');
    }
    const db = await this.dbProvider();
    const checksum = input.checksum || (await computeSimpleChecksum(input.dataUrl));
    const existing = await db.attachments.where('checksum').equals(checksum).first();
    if (existing) {
      return {
        id: existing.id,
        mimeType: existing.mimeType,
        fileName: existing.fileName,
        sizeBytes: existing.sizeBytes,
        width: existing.width,
        height: existing.height,
        checksum: existing.checksum,
        dataUrl: await blobToDataUrl(existing.blob),
        createdAt: existing.createdAt,
      };
    }

    const blob = dataUrlToBlob(input.dataUrl);
    const record: AttachmentRecord = {
      id: createId('att'),
      mimeType: input.mimeType || blob.type || 'image/png',
      fileName: input.fileName || 'attachment.png',
      sizeBytes: blob.size,
      width: input.width,
      height: input.height,
      checksum,
      blob,
      createdAt: Date.now(),
    };
    await db.attachments.put(record);
    return {
      id: record.id,
      mimeType: record.mimeType,
      fileName: record.fileName,
      sizeBytes: record.sizeBytes,
      width: record.width,
      height: record.height,
      checksum: record.checksum,
      dataUrl: input.dataUrl,
      createdAt: record.createdAt,
    };
  }

  async getAttachmentSerialized(id: string): Promise<SerializedAttachment | undefined> {
    const db = await this.dbProvider();
    const record = await db.attachments.get(id);
    if (!record) return undefined;
    return {
      id: record.id,
      mimeType: record.mimeType,
      fileName: record.fileName,
      sizeBytes: record.sizeBytes,
      width: record.width,
      height: record.height,
      checksum: record.checksum,
      dataUrl: await blobToDataUrl(record.blob),
      createdAt: record.createdAt,
    };
  }

  async cleanupOrphanedAttachments(): Promise<number> {
    const db = await this.dbProvider();
    const [items, attachments] = await Promise.all([db.items.toArray(), db.attachments.toArray()]);
    const referenced = new Set<string>();
    for (const item of items) {
      for (const attId of item.attachmentIds) {
        referenced.add(attId);
      }
      const matches = item.contentHtml.matchAll(/floatnote-att:\/\/([a-zA-Z0-9_-]+)/g);
      for (const m of matches) {
        if (m[1]) referenced.add(m[1]);
      }
    }

    const orphaned = attachments.filter((att) => !referenced.has(att.id)).map((att) => att.id);
    if (orphaned.length > 0) {
      await db.attachments.bulkDelete(orphaned);
    }
    return orphaned.length;
  }

  async addSearchHistory(query: string): Promise<void> {
    const cleaned = query.trim();
    if (cleaned.length < 2) return;
    const db = await this.dbProvider();
    const all = await db.searchHistory.toArray();
    const existing = all.find((entry) => entry.query.toLowerCase() === cleaned.toLowerCase());
    if (existing) {
      await db.searchHistory.put({ ...existing, query: cleaned, searchedAt: Date.now() });
    } else {
      await db.searchHistory.put({
        id: createId('sh'),
        query: cleaned,
        searchedAt: Date.now(),
      });
    }
    const sorted = await db.searchHistory.orderBy('searchedAt').reverse().toArray();
    if (sorted.length > 15) {
      await db.searchHistory.bulkDelete(sorted.slice(15).map((e) => e.id));
    }
  }

  async clearSearchHistory(): Promise<void> {
    const db = await this.dbProvider();
    await db.searchHistory.clear();
  }

  async getStorageStats(): Promise<StorageStats> {
    const db = await this.dbProvider();
    const [items, folders, attachments] = await Promise.all([
      db.items.toArray(),
      db.folders.count(),
      db.attachments.toArray(),
    ]);

    const notesCount = items.filter((i) => i.kind === 'note' && i.deletedAt === null).length;
    const recallCount = items.filter((i) => i.kind === 'recall' && i.deletedAt === null).length;
    const attachmentsBytes = attachments.reduce((acc, a) => acc + a.sizeBytes, 0);

    let estimatedQuotaBytes: number | undefined;
    let estimatedUsageBytes: number | undefined;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        estimatedQuotaBytes = est.quota;
        estimatedUsageBytes = est.usage;
      } catch {
        // ignore unsupported estimate
      }
    }

    return {
      totalItems: items.length,
      notesCount,
      recallCount,
      foldersCount: folders,
      attachmentsCount: attachments.length,
      attachmentsBytes,
      estimatedQuotaBytes,
      estimatedUsageBytes,
    };
  }

  async exportBackup(): Promise<FloatNoteBackupV1> {
    const db = await this.dbProvider();
    const [items, folders, attachments] = await Promise.all([
      db.items.toArray(),
      db.folders.toArray(),
      db.attachments.toArray(),
    ]);

    const serializedAttachments: SerializedAttachment[] = await Promise.all(
      attachments.map(async (att) => ({
        id: att.id,
        mimeType: att.mimeType,
        fileName: att.fileName,
        sizeBytes: att.sizeBytes,
        width: att.width,
        height: att.height,
        checksum: att.checksum,
        dataUrl: await blobToDataUrl(att.blob),
        createdAt: att.createdAt,
      })),
    );

    return {
      app: 'FloatNote',
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: Date.now(),
      schemaVersion: 1,
      items,
      folders,
      attachments: serializedAttachments,
    };
  }

  async importBackup(
    payload: unknown,
    mode: 'skip' | 'duplicate' | 'overwrite',
  ): Promise<BackupStatsResult> {
    const validation = validateBackupPayload(payload);
    if (!validation.valid || !validation.backup) {
      throw new ValidationError(validation.errors.join(' '));
    }

    const { backup } = validation;
    const db = await this.dbProvider();

    let importedItems = 0;
    let skippedItems = 0;
    let duplicatedItems = 0;
    let importedFolders = 0;
    let importedAttachments = 0;

    await db.transaction('rw', db.items, db.folders, db.attachments, async () => {
      for (const folder of backup.folders) {
        const exists = await db.folders.get(folder.id);
        if (!exists) {
          await db.folders.put(folder);
          importedFolders += 1;
        } else if (mode === 'overwrite') {
          await db.folders.put(folder);
        }
      }

      for (const att of backup.attachments) {
        const exists = await db.attachments.get(att.id);
        if (!exists || mode === 'overwrite') {
          const blob = dataUrlToBlob(att.dataUrl);
          await db.attachments.put({
            id: att.id,
            mimeType: att.mimeType,
            fileName: att.fileName,
            sizeBytes: blob.size,
            width: att.width,
            height: att.height,
            checksum: att.checksum,
            blob,
            createdAt: att.createdAt,
          });
          importedAttachments += 1;
        }
      }

      for (const item of backup.items) {
        const exists = await db.items.get(item.id);
        if (!exists) {
          await db.items.put(item);
          importedItems += 1;
        } else if (mode === 'skip') {
          skippedItems += 1;
        } else if (mode === 'overwrite') {
          await db.items.put({ ...item, revision: Math.max(item.revision, exists.revision + 1) });
          importedItems += 1;
        } else if (mode === 'duplicate') {
          await db.items.put({
            ...item,
            id: createId(item.kind === 'note' ? 'note' : 'rec'),
            title: `${item.title} (Imported)`,
            revision: 1,
          });
          duplicatedItems += 1;
        }
      }
    });

    return {
      importedItems,
      skippedItems,
      duplicatedItems,
      importedFolders,
      importedAttachments,
    };
  }

  async deleteAllData(): Promise<void> {
    const db = await this.dbProvider();
    await db.transaction(
      'rw',
      db.items,
      db.folders,
      db.attachments,
      db.drafts,
      db.searchHistory,
      async () => {
        await Promise.all([
          db.items.clear(),
          db.folders.clear(),
          db.attachments.clear(),
          db.drafts.clear(),
          db.searchHistory.clear(),
        ]);
      },
    );
  }
}

export const defaultRepository = new FloatNoteRepository();
