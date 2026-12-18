import Dexie, { type EntityTable } from 'dexie';
import { DB_NAME, DB_SCHEMA_VERSION } from '../constants/defaults';
import type {
  AttachmentRecord,
  DraftRecord,
  Folder,
  MemoryItem,
  MetaRecord,
  SearchHistoryEntry,
} from '../types/models';

export class FloatNoteDatabase extends Dexie {
  items!: EntityTable<MemoryItem, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  attachments!: EntityTable<AttachmentRecord, 'id'>;
  drafts!: EntityTable<DraftRecord, 'itemId'>;
  searchHistory!: EntityTable<SearchHistoryEntry, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor(name = DB_NAME) {
    super(name);

    this.version(1).stores({
      items:
        '&id, kind, recallType, folderId, *tags, [kind+deletedAt], sourceDomain, sourceUrl, isPinned, isFavorite, isArchived, deletedAt, createdAt, updatedAt',
      folders: '&id, name, sortOrder, createdAt, updatedAt',
      attachments: '&id, checksum, mimeType, createdAt',
      drafts: '&itemId, updatedAt, tabSessionId',
      searchHistory: '&id, query, searchedAt',
      meta: '&key',
    });
  }
}

let sharedDb: FloatNoteDatabase | null = null;
let initializedDb = false;

export function getDb(customName?: string): FloatNoteDatabase {
  if (customName) {
    return new FloatNoteDatabase(customName);
  }
  if (!sharedDb) {
    sharedDb = new FloatNoteDatabase();
  }
  return sharedDb;
}

export function resetDbInstanceForTests(): void {
  if (sharedDb) {
    sharedDb.close();
    sharedDb = null;
  }
  initializedDb = false;
}

export async function ensureDbReady(db: FloatNoteDatabase = getDb()): Promise<FloatNoteDatabase> {
  if (!db.isOpen()) {
    await db.open();
  }
  if (!initializedDb || db !== sharedDb) {
    const schemaMeta = await db.meta.get('schemaVersion');
    if (!schemaMeta) {
      await db.meta.put({ key: 'schemaVersion', value: DB_SCHEMA_VERSION });
      await db.meta.put({ key: 'lastMigrationAt', value: Date.now() });
    } else if (Number(schemaMeta.value) < DB_SCHEMA_VERSION) {
      // Reserved for future forward schema migrations
      await db.meta.put({ key: 'schemaVersion', value: DB_SCHEMA_VERSION });
      await db.meta.put({ key: 'lastMigrationAt', value: Date.now() });
    }
    if (db === sharedDb) {
      initializedDb = true;
    }
  }
  return db;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    return (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22
    );
  }
  if (err instanceof Error) {
    return /quota|storage.*full|disk.*full/i.test(`${err.name} ${err.message}`);
  }
  return false;
}
