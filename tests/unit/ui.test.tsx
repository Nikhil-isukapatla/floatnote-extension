import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DashboardShell } from '../../src/components/layout/DashboardShell';
import { DEFAULT_PREFERENCES } from '../../src/shared/constants/defaults';
import { getDb, resetDbInstanceForTests } from '../../src/shared/storage/db';
import { useFloatNoteStore } from '../../src/store/useFloatNoteStore';

describe('FloatNote DashboardShell UI integration', () => {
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
      activeTab: 'home',
      selectedItemId: null,
      notesFilter: 'all',
      recallFilter: 'all',
      searchQuery: '',
      captureModal: null,
      conflictState: null,
      toast: null,
      preferences: {
        ...DEFAULT_PREFERENCES,
        onboardingCompleted: true,
      },
    });
    await useFloatNoteStore.getState().updatePreferences({ onboardingCompleted: true });
  });

  it('renders Home dashboard, switches tabs, creates a new note, and toggles Dark theme', async () => {
    const { container } = render(
      <div className="h-[580px] w-[400px]">
        <DashboardShell
          mode="floating"
          pageContext={{ url: 'https://react.dev/learn', title: 'Quick Start – React' }}
        />
      </div>,
    );

    await waitFor(() => {
      expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    });

    // Create a note via Quick Actions
    fireEvent.click(screen.getByRole('button', { name: 'New Note' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Note title')).toBeInTheDocument();
    });

    // Open Settings and switch to Dark theme
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    await waitFor(() => {
      expect(screen.getByText('Appearance')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    await waitFor(() => {
      expect(container.querySelector('.fn-theme-root.dark')).not.toBeNull();
    });
  });

  it('shows On This Page when a saved Recall item matches the current URL', async () => {
    await useFloatNoteStore.getState().hydrate();
    await useFloatNoteStore.getState().createRecallItem({
      kind: 'recall',
      recallType: 'link',
      title: 'React Docs Reference',
      titleManual: true,
      contentHtml: '',
      contentText: 'Helpful React documentation',
      folderId: null,
      tags: ['react'],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      source: {
        url: 'https://react.dev/learn',
        title: 'Quick Start – React',
        domain: 'react.dev',
        capturedAt: Date.now(),
      },
      attachmentIds: [],
      linkedItemIds: [],
    });

    render(
      <div className="h-[580px] w-[400px]">
        <DashboardShell
          mode="floating"
          pageContext={{ url: 'https://react.dev/learn', title: 'Quick Start – React' }}
        />
      </div>,
    );

    await waitFor(() => {
      expect(screen.getByText('On This Page')).toBeInTheDocument();
      expect(screen.getAllByText('React Docs Reference').length).toBeGreaterThanOrEqual(1);
    });
  });
});
