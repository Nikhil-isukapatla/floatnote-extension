import type { Folder, MemoryItem, SerializedAttachment } from './models';
import type { Preferences } from './preferences';

export const BACKUP_FORMAT_VERSION = 1 as const;

export interface FloatNoteBackupV1 {
  app: 'FloatNote';
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  exportedAt: number;
  schemaVersion: number;
  items: MemoryItem[];
  folders: Folder[];
  attachments: SerializedAttachment[];
  preferences?: Partial<Preferences>;
}
