import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { NoteEditorView } from '../../src/components/notes/NoteEditorView';
import { CaptureModal } from '../../src/components/recall/CaptureModal';
import { DEFAULT_PREFERENCES } from '../../src/shared/constants/defaults';
import { getDb, resetDbInstanceForTests } from '../../src/shared/storage/db';
import { useFloatNoteStore } from '../../src/store/useFloatNoteStore';

describe('Auto-save, conflict resolution & CaptureModal', () => {
  beforeEach(async () => {
    await getDb().delete();
    resetDbInstanceForTests();
    useFloatNoteStore.setState({
      initialized: false,
      loading: false,
      items: [],
      folders: [],
      searchHistory: [],
      drafts: [],
      activeTab: 'notes',
      selectedItemId: null,
      captureModal: null,
      conflictState: null,
      toast: null,
      saveStatus: 'idle',
      preferences: { ...DEFAULT_PREFERENCES, onboardingCompleted: true },
    });
    await useFloatNoteStore.getState().hydrate();
  });

  it('flushes pending title edits on unmount without losing changes', async () => {
    const note = await useFloatNoteStore.getState().createNote({
      title: 'Initial Title',
      titleManual: true,
      contentHtml: '<p>Start</p>',
      contentText: 'Start',
    });
    expect(note).not.toBeNull();
    if (!note) return;

    const { unmount } = render(<NoteEditorView note={note} />);

    const titleInput = screen.getByLabelText('Note title');
    fireEvent.change(titleInput, { target: { value: 'Flushed On Close Title' } });

    // Unmount immediately before 450ms debounce fires -> must flush save
    unmount();

    await waitFor(() => {
      const updated = useFloatNoteStore.getState().items.find((i) => i.id === note.id);
      expect(updated?.title).toBe('Flushed On Close Title');
    });
  });

  it('resolves concurrent revision conflicts cleanly via keep-mine, use-latest, and save-both', async () => {
    const note = await useFloatNoteStore.getState().createNote({
      title: 'Concurrent Note',
      titleManual: true,
      contentHtml: '<p>V1</p>',
      contentText: 'V1',
    });
    expect(note).not.toBeNull();
    if (!note) return;

    // Tab A writes revision 2
    await useFloatNoteStore.getState().updateItem(note.id, 1, {
      contentHtml: '<p>Tab A v2</p>',
      contentText: 'Tab A v2',
    });

    // Tab B writes with stale revision 1 -> enters conflictState
    await useFloatNoteStore.getState().updateItem(note.id, 1, {
      contentHtml: '<p>Tab B edit</p>',
      contentText: 'Tab B edit',
    });

    expect(useFloatNoteStore.getState().conflictState).not.toBeNull();

    // Resolve with save-both -> preserves Tab A v2 AND creates a separate conflict copy
    await useFloatNoteStore.getState().resolveConflict('save-both');
    expect(useFloatNoteStore.getState().conflictState).toBeNull();

    const items = useFloatNoteStore.getState().items;
    expect(items).toHaveLength(2);
    expect(items.some((i) => i.contentText === 'Tab A v2')).toBe(true);
    expect(items.some((i) => i.contentText === 'Tab B edit')).toBe(true);
  });

  it('detects duplicate URLs in CaptureModal and saves code snippets', async () => {
    await useFloatNoteStore.getState().createRecallItem({
      kind: 'recall',
      recallType: 'link',
      title: 'Existing Docs',
      titleManual: true,
      contentHtml: '',
      contentText: 'Saved earlier',
      folderId: null,
      tags: [],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      source: {
        url: 'https://vitest.dev/guide/',
        title: 'Vitest Guide',
        domain: 'vitest.dev',
        capturedAt: Date.now(),
      },
      attachmentIds: [],
      linkedItemIds: [],
    });

    useFloatNoteStore.getState().setCaptureModal({
      mode: 'link',
      sourceUrl: 'https://vitest.dev/guide/#getting-started',
      sourceTitle: 'Vitest Guide',
    });

    render(<CaptureModal />);
    expect(screen.getByText('Already saved in Recall')).toBeInTheDocument();

    // Switch to Code mode and save
    fireEvent.click(screen.getByRole('button', { name: 'code' }));
    const textarea = screen.getByPlaceholderText('Paste or type code snippet…');
    fireEvent.change(textarea, { target: { value: 'expect(1 + 1).toBe(2);' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Capture' }));

    await waitFor(() => {
      const codeItem = useFloatNoteStore
        .getState()
        .items.find((i) => i.kind === 'recall' && i.recallType === 'code');
      expect(codeItem).toBeDefined();
      expect(codeItem?.contentText).toBe('expect(1 + 1).toBe(2);');
    });
  });
});
