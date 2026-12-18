import type { MemoryItem, RecallType, SortDirection, SortField } from '../types/models';
import { extractDomain, normalizeUrl } from './sanitize';

export type SearchTypeFilter = 'all' | 'note' | RecallType;
export type SearchDateFilter = 'all' | 'today' | '7d' | '30d';

export interface SearchFilters {
  query: string;
  type: SearchTypeFilter;
  dateRange: SearchDateFilter;
  domain?: string;
  folderId?: string | null;
  tag?: string;
  includeArchived?: boolean;
}

export interface SearchResultItem {
  item: MemoryItem;
  score: number;
  matchedFields: string[];
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

const SEARCH_STOP_WORDS = new Set([
  'i',
  'me',
  'my',
  'the',
  'a',
  'an',
  'from',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'about',
  'with',
  'and',
  'or',
  'information',
  'saved',
  'captured',
  'stuff',
  'items',
  'notes',
]);

export function tokenizeSearchQuery(rawQuery: string): string[] {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return [];
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const meaningful = rawTokens.filter((token) => !SEARCH_STOP_WORDS.has(token));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

export function searchMemoryItems(items: MemoryItem[], filters: SearchFilters): SearchResultItem[] {
  const now = Date.now();
  const queryLower = filters.query.trim().toLowerCase();
  const tokens = tokenizeSearchQuery(filters.query);

  const minTimestamp = (() => {
    switch (filters.dateRange) {
      case 'today': {
        const startOfDay = new Date(now);
        startOfDay.setHours(0, 0, 0, 0);
        return startOfDay.getTime();
      }
      case '7d':
        return now - 7 * 24 * 60 * 60 * 1000;
      case '30d':
        return now - 30 * 24 * 60 * 60 * 1000;
      default:
        return 0;
    }
  })();

  const results: SearchResultItem[] = [];

  for (const item of items) {
    if (item.deletedAt !== null) continue;
    if (!filters.includeArchived && item.isArchived) continue;

    if (filters.type !== 'all') {
      if (filters.type === 'note' && item.kind !== 'note') continue;
      if (filters.type !== 'note' && (item.kind !== 'recall' || item.recallType !== filters.type)) {
        continue;
      }
    }

    if (minTimestamp > 0 && item.updatedAt < minTimestamp && item.createdAt < minTimestamp) {
      continue;
    }

    if (filters.folderId !== undefined && filters.folderId !== null) {
      if (item.folderId !== filters.folderId) continue;
    }

    if (filters.tag) {
      const targetTag = filters.tag.toLowerCase();
      if (!item.tags.some((t) => t.toLowerCase() === targetTag)) continue;
    }

    if (filters.domain) {
      const domainFilter = filters.domain.toLowerCase();
      if ((item.source?.domain ?? '').toLowerCase() !== domainFilter) continue;
    }

    if (tokens.length === 0) {
      results.push({ item, score: item.isPinned ? 10 : 1, matchedFields: [] });
      continue;
    }

    const fields: Array<{ name: string; text: string; weight: number }> = [
      { name: 'title', text: item.title.toLowerCase(), weight: 8 },
      { name: 'tags', text: item.tags.join(' ').toLowerCase(), weight: 7 },
      { name: 'domain', text: (item.source?.domain ?? '').toLowerCase(), weight: 6 },
      { name: 'sourceTitle', text: (item.source?.title ?? '').toLowerCase(), weight: 5 },
      { name: 'url', text: (item.source?.url ?? '').toLowerCase(), weight: 4 },
      { name: 'caption', text: (item.caption ?? '').toLowerCase(), weight: 4 },
      { name: 'comment', text: (item.personalComment ?? '').toLowerCase(), weight: 4 },
      { name: 'language', text: (item.codeLanguage ?? '').toLowerCase(), weight: 3 },
      { name: 'content', text: item.contentText.toLowerCase(), weight: 3 },
    ];

    let allTokensMatched = true;
    let totalScore = 0;
    const matchedFieldsSet = new Set<string>();

    for (const token of tokens) {
      let tokenMatched = false;
      for (const field of fields) {
        if (!field.text) continue;
        if (field.text.includes(token)) {
          tokenMatched = true;
          totalScore += field.weight;
          matchedFieldsSet.add(field.name);
        }
      }
      if (!tokenMatched) {
        allTokensMatched = false;
        break;
      }
    }

    if (!allTokensMatched) continue;

    // Bonus for exact phrase match
    if (queryLower.length >= 2) {
      for (const field of fields) {
        if (field.text && field.text.includes(queryLower)) {
          totalScore += field.weight * 2;
        }
      }
    }

    if (item.isPinned) totalScore += 2;
    if (item.isFavorite) totalScore += 1;

    results.push({
      item,
      score: totalScore,
      matchedFields: Array.from(matchedFieldsSet),
    });
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.updatedAt - a.item.updatedAt;
  });

  return results;
}

export function getHighlightSegments(text: string, query: string): HighlightSegment[] {
  if (!text) return [];
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return [{ text, match: false }];

  const escaped = tokens
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (escaped.length === 0) return [{ text, match: false }];

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  const lowerSet = new Set(tokens.map((t) => t.toLowerCase()));

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: lowerSet.has(part.toLowerCase()),
    }));
}

export interface OnThisPageResult {
  currentUrl: string;
  currentDomain: string;
  exactMatches: MemoryItem[];
  domainMatches: MemoryItem[];
}

export function matchOnThisPage(items: MemoryItem[], rawUrl: string): OnThisPageResult {
  const normalizedCurrent = normalizeUrl(rawUrl);
  const currentDomain = extractDomain(rawUrl);

  if (!normalizedCurrent && !currentDomain) {
    return { currentUrl: rawUrl, currentDomain: '', exactMatches: [], domainMatches: [] };
  }

  const exactMatches: MemoryItem[] = [];
  const domainMatches: MemoryItem[] = [];

  for (const item of items) {
    if (item.deletedAt !== null || item.isArchived) continue;
    const itemUrl = item.source?.url ? normalizeUrl(item.source.url) : '';
    const itemDomain = item.source?.domain ? item.source.domain.toLowerCase() : '';

    if (itemUrl && normalizedCurrent && itemUrl === normalizedCurrent) {
      exactMatches.push(item);
    } else if (itemDomain && currentDomain && itemDomain === currentDomain) {
      domainMatches.push(item);
    }
  }

  exactMatches.sort((a, b) => b.updatedAt - a.updatedAt);
  domainMatches.sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    currentUrl: normalizedCurrent || rawUrl,
    currentDomain,
    exactMatches,
    domainMatches,
  };
}

export function sortMemoryItems(
  items: MemoryItem[],
  sortBy: SortField,
  direction: SortDirection,
): MemoryItem[] {
  const factor = direction === 'asc' ? 1 : -1;
  return items.slice().sort((a, b) => {
    // Pinned items always come first when not in trash
    if (a.deletedAt === null && b.deletedAt === null && a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }

    if (sortBy === 'title') {
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) * factor;
    }
    if (sortBy === 'createdAt') {
      return (a.createdAt - b.createdAt) * factor;
    }
    return (a.updatedAt - b.updatedAt) * factor;
  });
}
