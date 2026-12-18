import { describe, expect, it } from 'vitest';
import type { MemoryItem } from '../../src/shared/types/models';
import {
  itemToMarkdown,
  itemToPlainText,
  validateBackupPayload,
} from '../../src/shared/utils/export';
import {
  deriveTitleFromContent,
  extractDomain,
  isSafeImageSrc,
  isSafeUrl,
  normalizeUrl,
  sanitizeHtml,
  sanitizeHtmlWithoutDom,
} from '../../src/shared/utils/sanitize';

describe('Sanitization, URL safety & Export serialization', () => {
  it('strips dangerous scripts, event handlers, and javascript: links from HTML', () => {
    const dirty =
      '<p onclick="alert(1)">Hello <strong>World</strong></p><script>evil()</script><a href="javascript:alert(2)">Bad</a><a href="https://example.com">Good</a>';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<strong>World</strong>');
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain('rel="noopener noreferrer"');

    const swClean = sanitizeHtmlWithoutDom(dirty);
    expect(swClean).not.toContain('<script');
    expect(swClean).not.toContain('onclick');
    expect(swClean).not.toContain('javascript:');
    expect(swClean).toContain('<strong>World</strong>');
    expect(swClean).toContain('href="https://example.com"');
    expect(swClean).toContain('rel="noopener noreferrer"');
  });

  it('validates URLs, domains, and image sources safely', () => {
    expect(isSafeUrl('https://docs.python.org/3/')).toBe(true);
    expect(isSafeUrl('javascript:void(0)')).toBe(false);
    expect(isSafeImageSrc('floatnote-att://att_123')).toBe(true);
    expect(isSafeImageSrc('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    expect(extractDomain('https://www.github.com/openai')).toBe('github.com');
    expect(normalizeUrl('https://example.com/docs/#intro')).toBe('https://example.com/docs');
    expect(deriveTitleFromContent('\n\n  First Meaningful Line \nSecond line')).toBe(
      'First Meaningful Line',
    );
  });

  it('serializes notes cleanly to Markdown and Plain Text preserving formatting and metadata', () => {
    const item: MemoryItem = {
      id: 'n_exp',
      kind: 'note',
      title: 'Architecture Notes',
      titleManual: true,
      contentHtml:
        '<h2>Overview</h2><p>Built with <strong>React</strong> and <em>Dexie</em>.</p><ul><li>Item one</li></ul><pre><code>const x = 1;</code></pre>',
      contentText: 'Overview\nBuilt with React and Dexie.\nItem one\nconst x = 1;',
      folderId: 'fld_1',
      tags: ['architecture', 'mvp'],
      isPinned: false,
      isFavorite: false,
      isArchived: false,
      deletedAt: null,
      createdAt: 1700000000000,
      updatedAt: 1700000500000,
      revision: 2,
      source: {
        url: 'https://example.com/arch',
        title: 'Arch Guide',
        domain: 'example.com',
        capturedAt: 1700000000000,
      },
      attachmentIds: [],
      linkedItemIds: [],
    };

    const md = itemToMarkdown(item, 'Engineering');
    expect(md).toContain('# Architecture Notes');
    expect(md).toContain('- **Folder**: Engineering');
    expect(md).toContain('#architecture');
    expect(md).toContain('## Overview');
    expect(md).toContain('**React**');
    expect(md).toContain('- Item one');
    expect(md).toContain('```');

    const txt = itemToPlainText(item, 'Engineering');
    expect(txt).toContain('Architecture Notes');
    expect(txt).toContain('Folder: Engineering');
    expect(txt).toContain('Built with React and Dexie.');
  });

  it('validates and sanitizes imported backups while rejecting malformed payloads', () => {
    expect(validateBackupPayload(null).valid).toBe(false);
    expect(validateBackupPayload({ app: 'Other', formatVersion: 1 }).valid).toBe(false);

    const validated = validateBackupPayload({
      app: 'FloatNote',
      formatVersion: 1,
      exportedAt: Date.now(),
      schemaVersion: 1,
      folders: [{ id: 'f1', name: 'Study' }],
      attachments: [],
      items: [
        {
          id: 'n1',
          kind: 'note',
          title: 'Imported',
          contentHtml: '<p>Safe</p><script>bad()</script>',
          tags: ['study'],
        },
      ],
    });

    expect(validated.valid).toBe(true);
    expect(validated.backup?.items[0]?.contentHtml).toBe('<p>Safe</p>');
  });
});
