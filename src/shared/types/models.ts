export type ItemKind = 'note' | 'recall';

export type RecallType = 'text' | 'link' | 'image' | 'screenshot' | 'code';

export type SortField = 'updatedAt' | 'createdAt' | 'title';
export type SortDirection = 'asc' | 'desc';

export interface SourceMetadata {
  url: string;
  title: string;
  domain: string;
  capturedAt: number;
}

export interface MemoryItem {
  id: string;
  kind: ItemKind;
  recallType?: RecallType;
  title: string;
  titleManual: boolean;
  contentHtml: string;
  contentText: string;
  codeLanguage?: string;
  caption?: string;
  personalComment?: string;
  folderId: string | null;
  tags: string[];
  isPinned: boolean;
  isFavorite: boolean;
  isArchived: boolean;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  revision: number;
  source?: SourceMetadata;
  attachmentIds: string[];
  remoteImageUrl?: string;
  linkedItemIds: string[];
}

export interface Folder {
  id: string;
  name: string;
  color?: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface AttachmentRecord {
  id: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  checksum: string;
  blob: Blob;
  createdAt: number;
}

export interface SerializedAttachment {
  id: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  checksum: string;
  dataUrl: string;
  createdAt: number;
}

export interface DraftRecord {
  itemId: string;
  title: string;
  titleManual: boolean;
  contentHtml: string;
  contentText: string;
  baseRevision: number;
  tabSessionId: string;
  updatedAt: number;
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  searchedAt: number;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export interface StorageStats {
  totalItems: number;
  notesCount: number;
  recallCount: number;
  foldersCount: number;
  attachmentsCount: number;
  attachmentsBytes: number;
  estimatedQuotaBytes?: number;
  estimatedUsageBytes?: number;
}

export interface ConflictErrorPayload {
  code: 'CONFLICT';
  latestItem: MemoryItem;
  attemptedRevision: number;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'conflict' | 'error';

export type NavTab = 'home' | 'notes' | 'recall' | 'search' | 'settings';

export type NotesFilterView =
  'all' | 'pinned' | 'favorites' | 'archived' | 'trash' | { folderId: string } | { tag: string };

export type RecallFilterView =
  | 'all'
  | 'text'
  | 'link'
  | 'image'
  | 'screenshot'
  | 'code'
  | 'favorites'
  | 'archived'
  | 'trash'
  | { folderId: string }
  | { tag: string };
