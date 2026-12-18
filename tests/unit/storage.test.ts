import { beforeEach, describe, expect, it } from 'vitest';
import { FloatNoteDatabase, isQuotaExceededError } from '../../src/shared/storage/db';
import {
  ConflictError,
  FloatNoteRepository,
  ValidationError,
} from '../../src/shared/storage/repository';

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('FloatNoteRepository & Dexie storage', () => {
  let db: FloatNoteDatabase;
  let repo: FloatNoteRepository;

  beforeEach(async () => {
    const dbName = `floatnote_test_${Math.random().toString(36).slice(2)}`;
    db = new FloatNoteDatabase(dbName);
    await db.open();
    repo = new FloatNoteRepository(db);
  });

  it('creates notes with auto-generated title, updates, duplicates, and deletes safely', async () => {
    const created = await repo.createItem({
      kind: 'note',
      title: '',
      titleManual: false,
      contentHtml: '<p>Meeting notes for Q4 roadmap</p><p>Follow up on launch checklist.</p>',
      contentText: 'Meeting notes for Q4 roadmap\nFollow up on launch checklist.',
      folderId: null,
      tags: ['#Roadmap', 'Q4', 'roadmap'],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      attachmentIds: [],
      linkedItemIds: [],
    });

    expect(created.title).toBe('Meeting notes for Q4 roadmap');
    expect(created.revision).toBe(1);
    expect(created.tags).toEqual(['Roadmap', 'Q4']);

    const updated = await repo.updateItem({
      id: created.id,
      expectedRevision: created.revision,
      patch: {
        title: 'Custom Roadmap Title',
        titleManual: true,
        isPinned: true,
      },
    });

    expect(updated.title).toBe('Custom Roadmap Title');
    expect(updated.revision).toBe(2);
    expect(updated.isPinned).toBe(true);

    const copy = await repo.duplicateItem(updated.id);
    expect(copy.id).not.toBe(updated.id);
    expect(copy.title).toBe('Custom Roadmap Title (Copy)');
    expect(copy.isPinned).toBe(false);

    const trashed = await repo.softDeleteItem(copy.id);
    expect(trashed.deletedAt).not.toBeNull();

    const restored = await repo.restoreItem(copy.id);
    expect(restored.deletedAt).toBeNull();

    await repo.permanentDeleteItem(copy.id);
    expect(await repo.getItem(copy.id)).toBeUndefined();
  });

  it('detects concurrent revision conflicts instead of silently overwriting', async () => {
    const note = await repo.createItem({
      kind: 'note',
      title: 'Shared Note',
      titleManual: true,
      contentHtml: '<p>Initial content</p>',
      contentText: 'Initial content',
      folderId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      attachmentIds: [],
      linkedItemIds: [],
    });

    // Tab A updates note -> revision becomes 2
    await repo.updateItem({
      id: note.id,
      expectedRevision: 1,
      patch: { contentHtml: '<p>Tab A edit</p>', contentText: 'Tab A edit' },
    });

    // Tab B still holds revision 1 -> must throw ConflictError
    await expect(
      repo.updateItem({
        id: note.id,
        expectedRevision: 1,
        patch: { contentHtml: '<p>Tab B edit</p>', contentText: 'Tab B edit' },
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const latest = await repo.getItem(note.id);
    expect(latest?.contentText).toBe('Tab A edit');
  });

  it('saves and recovers unfinished drafts and clears them upon full save', async () => {
    const note = await repo.createItem({
      kind: 'note',
      title: 'Draft Test',
      titleManual: true,
      contentHtml: '<p>Saved body</p>',
      contentText: 'Saved body',
      folderId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      attachmentIds: [],
      linkedItemIds: [],
    });

    await repo.saveDraft({
      itemId: note.id,
      title: 'Draft Test',
      titleManual: true,
      contentHtml: '<p>Unsaved draft in progress</p>',
      contentText: 'Unsaved draft in progress',
      baseRevision: note.revision,
      tabSessionId: 'tab_1',
      updatedAt: Date.now(),
    });

    const draft = await repo.getDraft(note.id);
    expect(draft?.contentText).toBe('Unsaved draft in progress');

    await repo.updateItem({
      id: note.id,
      expectedRevision: note.revision,
      patch: {
        contentHtml: '<p>Committed content</p>',
        contentText: 'Committed content',
      },
    });

    expect(await repo.getDraft(note.id)).toBeUndefined();
  });

  it('supports shared folders for both Notes and Recall items and keeps items when folder deleted', async () => {
    const folder = await repo.createFolder('Research');
    const note = await repo.createItem({
      kind: 'note',
      title: 'Paper Notes',
      titleManual: true,
      contentHtml: '<p>Findings</p>',
      contentText: 'Findings',
      folderId: folder.id,
      tags: [],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      attachmentIds: [],
      linkedItemIds: [],
    });
    const recall = await repo.createItem({
      kind: 'recall',
      recallType: 'link',
      title: 'Reference Docs',
      titleManual: true,
      contentHtml: '',
      contentText: 'https://developer.chrome.com/docs/extensions',
      folderId: folder.id,
      tags: ['chrome'],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      source: {
        url: 'https://developer.chrome.com/docs/extensions',
        title: 'Chrome Extensions Docs',
        domain: 'developer.chrome.com',
        capturedAt: Date.now(),
      },
      attachmentIds: [],
      linkedItemIds: [],
    });

    await repo.linkItems(note.id, recall.id);
    const linkedNote = await repo.getItem(note.id);
    const linkedRecall = await repo.getItem(recall.id);
    expect(linkedNote?.linkedItemIds).toContain(recall.id);
    expect(linkedRecall?.linkedItemIds).toContain(note.id);

    await repo.renameFolder(folder.id, 'Chrome Research');
    await repo.deleteFolder(folder.id);

    expect((await repo.getItem(note.id))?.folderId).toBeNull();
    expect((await repo.getItem(recall.id))?.folderId).toBeNull();
  });

  it('deduplicates attachments by checksum and cleans up orphaned attachments on permanent delete', async () => {
    const att1 = await repo.saveAttachment({
      mimeType: 'image/png',
      fileName: 'shot1.png',
      sizeBytes: 100,
      checksum: 'abc123',
      dataUrl: SAMPLE_PNG_DATA_URL,
    });
    const att2 = await repo.saveAttachment({
      mimeType: 'image/png',
      fileName: 'shot2.png',
      sizeBytes: 100,
      checksum: 'abc123',
      dataUrl: SAMPLE_PNG_DATA_URL,
    });
    expect(att1.id).toBe(att2.id);

    const recall = await repo.createItem({
      kind: 'recall',
      recallType: 'screenshot',
      title: 'UI Bug',
      titleManual: true,
      contentHtml: '',
      contentText: 'Captured bug screenshot',
      folderId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      attachmentIds: [att1.id],
      linkedItemIds: [],
    });

    expect((await repo.getStorageStats()).attachmentsCount).toBe(1);
    await repo.permanentDeleteItem(recall.id);
    expect((await repo.getStorageStats()).attachmentsCount).toBe(0);
  });

  it('exports full JSON backup and validates/imports safely with duplicate handling', async () => {
    const att = await repo.saveAttachment({
      mimeType: 'image/png',
      fileName: 'img.png',
      sizeBytes: 64,
      checksum: 'chk_1',
      dataUrl: SAMPLE_PNG_DATA_URL,
    });
    const folder = await repo.createFolder('Work');
    await repo.createItem({
      kind: 'note',
      title: 'Work Plan',
      titleManual: true,
      contentHtml: `<p>Check image</p><img data-attachment-id="${att.id}" src="floatnote-att://${att.id}" />`,
      contentText: 'Check image',
      folderId: folder.id,
      tags: ['work'],
      isPinned: true,
      isFavorite: false,
      isArchived: false,
      attachmentIds: [att.id],
      linkedItemIds: [],
    });

    const backup = await repo.exportBackup();
    expect(backup.items).toHaveLength(1);
    expect(backup.folders).toHaveLength(1);
    expect(backup.attachments).toHaveLength(1);

    // Import with duplicate mode when item already exists
    const dupResult = await repo.importBackup(backup, 'duplicate');
    expect(dupResult.duplicatedItems).toBe(1);
    expect((await repo.listAllData()).items).toHaveLength(2);

    // Invalid payload must throw ValidationError
    await expect(repo.importBackup({ wrong: true }, 'skip')).rejects.toBeInstanceOf(
      ValidationError,
    );

    // Wipe and re-import cleanly
    await repo.deleteAllData();
    expect((await repo.listAllData()).items).toHaveLength(0);
    const restoreRes = await repo.importBackup(backup, 'skip');
    expect(restoreRes.importedItems).toBe(1);
    expect(restoreRes.importedFolders).toBe(1);
    expect(restoreRes.importedAttachments).toBe(1);
  });

  it('identifies storage quota exceeded errors reliably', () => {
    const quotaErr = new DOMException('Quota exceeded', 'QuotaExceededError');
    expect(isQuotaExceededError(quotaErr)).toBe(true);
    expect(isQuotaExceededError(new Error('Network timeout'))).toBe(false);
  });
});
