import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Clock, FileText, Filter, Search, Trash2, X } from 'lucide-react';
import { formatRelativeDate, truncateText } from '../../shared/utils/format';
import {
  searchMemoryItems,
  type SearchDateFilter,
  type SearchTypeFilter,
} from '../../shared/utils/search';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { HighlightText } from '../common/HighlightText';

export const GlobalSearchView: React.FC = () => {
  const items = useFloatNoteStore((s) => s.items);
  const folders = useFloatNoteStore((s) => s.folders);
  const searchHistory = useFloatNoteStore((s) => s.searchHistory);
  const searchQuery = useFloatNoteStore((s) => s.searchQuery);

  const setSearchQuery = useFloatNoteStore((s) => s.setSearchQuery);
  const setActiveTab = useFloatNoteStore((s) => s.setActiveTab);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);
  const recordSearch = useFloatNoteStore((s) => s.recordSearch);
  const clearSearchHistory = useFloatNoteStore((s) => s.clearSearchHistory);

  const [typeFilter, setTypeFilter] = useState<SearchTypeFilter>('all');
  const [dateFilter, setDateFilter] = useState<SearchDateFilter>('all');
  const [folderFilter, setFolderFilter] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      void recordSearch(trimmed);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [searchQuery, recordSearch]);

  const availableDomains = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.deletedAt === null && item.source?.domain) {
        set.add(item.source.domain);
      }
    }
    return Array.from(set).sort();
  }, [items]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.deletedAt === null) {
        item.tags.forEach((t) => set.add(t));
      }
    }
    return Array.from(set).sort();
  }, [items]);

  const results = useMemo(
    () =>
      searchMemoryItems(items, {
        query: searchQuery,
        type: typeFilter,
        dateRange: dateFilter,
        folderId: folderFilter || undefined,
        domain: domainFilter || undefined,
        tag: tagFilter || undefined,
      }),
    [items, searchQuery, typeFilter, dateFilter, folderFilter, domainFilter, tagFilter],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [searchQuery, typeFilter, dateFilter, folderFilter, domainFilter, tagFilter]);

  const openResult = (id: string, kind: 'note' | 'recall') => {
    if (searchQuery.trim().length >= 2) {
      void recordSearch(searchQuery.trim());
    }
    setActiveTab(kind === 'note' ? 'notes' : 'recall');
    setSelectedItemId(id);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (idx + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (idx - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      const selected = results[activeIndex];
      if (selected) {
        e.preventDefault();
        openResult(selected.item.id, selected.item.kind);
      }
    }
  };

  return (
    <div className="flex h-full flex-col bg-fn-bg text-fn-text">
      {/* Search Header */}
      <div className="border-b border-fn-border p-3 space-y-2">
        <div className="flex items-center gap-2 rounded-xl border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 focus-within:border-fn-accent">
          <Search className="h-4 w-4 shrink-0 text-fn-textSecondary" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search notes, Recall snippets, domains, tags…"
            aria-label="Global search input"
            className="w-full bg-transparent text-xs text-fn-text placeholder:text-fn-textSecondary outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search query"
              className="rounded p-0.5 text-fn-textSecondary hover:text-fn-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            title="Toggle search filters"
            aria-label="Toggle search filters"
            className={`rounded-md p-1 ${
              showFilters
                ? 'bg-fn-accent text-[#18181B]'
                : 'text-fn-textSecondary hover:text-fn-text'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Type Filter Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 fn-scrollbar">
          {(
            [
              ['all', 'All'],
              ['note', 'Notes'],
              ['text', 'Text'],
              ['link', 'Links'],
              ['image', 'Images'],
              ['screenshot', 'Screenshots'],
              ['code', 'Code'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTypeFilter(val)}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                typeFilter === val
                  ? 'bg-fn-accent text-[#18181B]'
                  : 'border border-fn-border text-fn-textSecondary hover:text-fn-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Extended Filters */}
        {showFilters && (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-fn-border bg-fn-bgSecondary p-2 text-[11px]">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as SearchDateFilter)}
              aria-label="Filter by date"
              className="rounded-lg border border-fn-border bg-fn-bg px-2 py-1 outline-none"
            >
              <option value="all">Any Date</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              aria-label="Filter by folder"
              className="rounded-lg border border-fn-border bg-fn-bg px-2 py-1 outline-none"
            >
              <option value="">All Folders</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              aria-label="Filter by website domain"
              className="rounded-lg border border-fn-border bg-fn-bg px-2 py-1 outline-none"
            >
              <option value="">All Domains</option>
              {availableDomains.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              aria-label="Filter by tag"
              className="rounded-lg border border-fn-border bg-fn-bg px-2 py-1 outline-none"
            >
              <option value="">All Tags</option>
              {availableTags.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Recent Searches */}
      {!searchQuery.trim() && searchHistory.length > 0 && (
        <div className="border-b border-fn-border px-3 py-2">
          <div className="flex items-center justify-between text-[11px] text-fn-textSecondary">
            <span className="inline-flex items-center gap-1 font-medium">
              <Clock className="h-3 w-3" />
              Recent Searches
            </span>
            <button
              type="button"
              onClick={() => void clearSearchHistory()}
              className="inline-flex items-center gap-1 hover:text-fn-danger"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {searchHistory.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSearchQuery(entry.query)}
                className="rounded-full border border-fn-border bg-fn-bgSecondary px-2.5 py-0.5 text-[11px] hover:border-fn-accent"
              >
                {entry.query}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search Results */}
      <div className="flex-1 overflow-y-auto fn-scrollbar p-2.5 space-y-1.5">
        {results.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center p-6 text-center text-fn-textSecondary">
            <Search className="h-6 w-6 opacity-40" />
            <p className="mt-2 text-xs font-medium text-fn-text">No matching items</p>
            <p className="mt-1 text-[11px]">
              Try keywords, domains like <span className="font-mono">github.com</span>, or clear
              active filters.
            </p>
          </div>
        ) : (
          results.map(({ item }, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openResult(item.id, item.kind)}
              className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                idx === activeIndex
                  ? 'border-fn-accent bg-fn-accent/10'
                  : 'border-fn-border bg-fn-bg hover:bg-fn-bgSecondary/70'
              }`}
            >
              {item.kind === 'note' ? (
                <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fn-accent" />
              ) : (
                <Bookmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fn-accent" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <HighlightText
                    text={item.title || 'Untitled'}
                    query={searchQuery}
                    className="truncate text-xs font-semibold text-fn-text"
                  />
                  <span className="shrink-0 text-[10px] text-fn-textSecondary">
                    {formatRelativeDate(item.updatedAt)}
                  </span>
                </div>
                {item.contentText && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-fn-textSecondary">
                    <HighlightText text={truncateText(item.contentText, 120)} query={searchQuery} />
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-fn-textSecondary">
                  <span className="rounded bg-fn-bgSecondary px-1.5 py-0.5 uppercase font-semibold">
                    {item.kind === 'note' ? 'Note' : item.recallType}
                  </span>
                  {item.source?.domain && (
                    <HighlightText text={item.source.domain} query={searchQuery} />
                  )}
                  {item.tags.slice(0, 3).map((tag) => (
                    <HighlightText
                      key={tag}
                      text={`#${tag}`}
                      query={searchQuery}
                      className="text-fn-text"
                    />
                  ))}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
