import { describe, expect, it } from 'vitest';
import type { MemoryItem } from '../../src/shared/types/models';
import {
  getHighlightSegments,
  matchOnThisPage,
  searchMemoryItems,
  sortMemoryItems,
} from '../../src/shared/utils/search';

const now = Date.now();

const sampleItems: MemoryItem[] = [
  {
    id: 'n1',
    kind: 'note',
    title: 'React Hooks Patterns',
    titleManual: true,
    contentHtml: '<p>Use custom hooks for clean state encapsulation.</p>',
    contentText: 'Use custom hooks for clean state encapsulation.',
    folderId: 'fld_dev',
    tags: ['react', 'frontend'],
    isPinned: true,
    isFavorite: true,
    isArchived: false,
    deletedAt: null,
    createdAt: now - 50000,
    updatedAt: now - 1000,
    revision: 1,
    attachmentIds: [],
    linkedItemIds: [],
  },
  {
    id: 'r1',
    kind: 'recall',
    recallType: 'link',
    title: 'JavaScript Tutorial — Closures & Async',
    titleManual: true,
    contentHtml: '',
    contentText: 'Modern JavaScript tutorial covering closures and promises.',
    folderId: 'fld_dev',
    tags: ['javascript', 'tutorial'],
    isPinned: false,
    isFavorite: false,
    isArchived: false,
    deletedAt: null,
    createdAt: now - 20000,
    updatedAt: now - 2000,
    revision: 1,
    source: {
      url: 'https://www.youtube.com/watch?v=abc123',
      title: 'JavaScript Tutorial on YouTube',
      domain: 'youtube.com',
      capturedAt: now - 20000,
    },
    attachmentIds: [],
    linkedItemIds: [],
  },
  {
    id: 'r2',
    kind: 'recall',
    recallType: 'code',
    title: 'GitHub Action CI Snippet',
    titleManual: true,
    contentHtml: '',
    contentText: 'npm run verify',
    codeLanguage: 'yaml',
    folderId: null,
    tags: ['ci'],
    isPinned: false,
    isFavorite: false,
    isArchived: false,
    deletedAt: null,
    createdAt: now - 10 * 24 * 60 * 60 * 1000,
    updatedAt: now - 10 * 24 * 60 * 60 * 1000,
    revision: 1,
    source: {
      url: 'https://github.com/user/repo/blob/main/.github/workflows/ci.yml',
      title: 'GitHub CI',
      domain: 'github.com',
      capturedAt: now - 10 * 24 * 60 * 60 * 1000,
    },
    attachmentIds: [],
    linkedItemIds: [],
  },
  {
    id: 'r_deleted',
    kind: 'recall',
    recallType: 'text',
    title: 'Deleted React Note',
    titleManual: true,
    contentHtml: '',
    contentText: 'Should not appear in active search',
    folderId: null,
    tags: ['react'],
    isPinned: false,
    isFavorite: false,
    isArchived: false,
    deletedAt: now - 500,
    createdAt: now - 1000,
    updatedAt: now - 500,
    revision: 1,
    attachmentIds: [],
    linkedItemIds: [],
  },
];

describe('Unified search & On This Page', () => {
  it('finds items across titles, content, domains, and tags while excluding deleted items', () => {
    const reactResults = searchMemoryItems(sampleItems, {
      query: 'React',
      type: 'all',
      dateRange: 'all',
    });
    expect(reactResults.map((r) => r.item.id)).toEqual(['n1']);

    const jsTutorial = searchMemoryItems(sampleItems, {
      query: 'JavaScript tutorial',
      type: 'all',
      dateRange: 'all',
    });
    expect(jsTutorial.map((r) => r.item.id)).toEqual(['r1']);

    const youtubeQuery = searchMemoryItems(sampleItems, {
      query: 'Information I saved from YouTube',
      type: 'all',
      dateRange: 'all',
    });
    expect(youtubeQuery.map((r) => r.item.id)).toEqual(['r1']);

    const githubQuery = searchMemoryItems(sampleItems, {
      query: 'github.com',
      type: 'all',
      dateRange: 'all',
    });
    expect(githubQuery.map((r) => r.item.id)).toEqual(['r2']);
  });

  it('applies type, date, folder, domain, and tag filters accurately', () => {
    const onlyCode = searchMemoryItems(sampleItems, {
      query: '',
      type: 'code',
      dateRange: 'all',
    });
    expect(onlyCode.map((r) => r.item.id)).toEqual(['r2']);

    const last7d = searchMemoryItems(sampleItems, {
      query: '',
      type: 'all',
      dateRange: '7d',
    });
    expect(last7d.map((r) => r.item.id).sort()).toEqual(['n1', 'r1']);

    const byDomain = searchMemoryItems(sampleItems, {
      query: '',
      type: 'all',
      dateRange: 'all',
      domain: 'github.com',
    });
    expect(byDomain.map((r) => r.item.id)).toEqual(['r2']);
  });

  it('builds accurate keyword highlight segments', () => {
    const segs = getHighlightSegments('Learn React Hooks today', 'react');
    expect(segs).toEqual([
      { text: 'Learn ', match: false },
      { text: 'React', match: true },
      { text: ' Hooks today', match: false },
    ]);
  });

  it('matches On This Page by exact URL and same domain separately', () => {
    const exactAndDomain = matchOnThisPage(
      sampleItems,
      'https://www.youtube.com/watch?v=abc123#t=30',
    );
    expect(exactAndDomain.exactMatches.map((i) => i.id)).toEqual(['r1']);
    expect(exactAndDomain.domainMatches).toHaveLength(0);

    const domainOnly = matchOnThisPage(sampleItems, 'https://github.com/other/project');
    expect(domainOnly.exactMatches).toHaveLength(0);
    expect(domainOnly.domainMatches.map((i) => i.id)).toEqual(['r2']);
  });

  it('keeps pinned items first when sorting active items', () => {
    const active = sampleItems.filter((i) => i.deletedAt === null);
    const byTitleAsc = sortMemoryItems(active, 'title', 'asc');
    expect(byTitleAsc[0]?.id).toBe('n1'); // pinned always comes first
  });
});
