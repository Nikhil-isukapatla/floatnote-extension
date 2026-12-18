import { BACKUP_FORMAT_VERSION, type FloatNoteBackupV1 } from '../types/backup';
import type { Folder, MemoryItem, SerializedAttachment } from '../types/models';
import { htmlToPlainText, isSafeImageSrc, isSafeUrl, sanitizeHtml } from './sanitize';

export function htmlToMarkdown(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return htmlToPlainText(html);
  }

  const doc = new DOMParser().parseFromString(sanitizeHtml(html), 'text/html');

  function convertNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent ?? '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const children = Array.from(el.childNodes).map(convertNode).join('');

    switch (tag) {
      case 'h1':
        return `# ${children.trim()}\n\n`;
      case 'h2':
        return `## ${children.trim()}\n\n`;
      case 'h3':
        return `### ${children.trim()}\n\n`;
      case 'h4':
        return `#### ${children.trim()}\n\n`;
      case 'p':
        return `${children.trim()}\n\n`;
      case 'br':
        return '\n';
      case 'strong':
      case 'b':
        return `**${children}**`;
      case 'em':
      case 'i':
        return `*${children}*`;
      case 'u':
        return `<u>${children}</u>`;
      case 's':
      case 'del':
        return `~~${children}~~`;
      case 'mark':
        return `==${children}==`;
      case 'code': {
        if (el.parentElement?.tagName.toLowerCase() === 'pre') {
          return children;
        }
        return `\`${children}\``;
      }
      case 'pre':
        return `\`\`\`\n${el.textContent ?? ''}\n\`\`\`\n\n`;
      case 'blockquote':
        return `${children
          .trim()
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n')}\n\n`;
      case 'hr':
        return `---\n\n`;
      case 'a': {
        const href = el.getAttribute('href') ?? '';
        return href ? `[${children}](${href})` : children;
      }
      case 'img': {
        const src = el.getAttribute('src') ?? '';
        const alt = el.getAttribute('alt') ?? 'image';
        return src ? `![${alt}](${src})\n\n` : '';
      }
      case 'ul': {
        const isTaskList = el.getAttribute('data-type') === 'taskList';
        const items = Array.from(el.children)
          .map((li) => {
            if (isTaskList) {
              const checked =
                li.getAttribute('data-checked') === 'true' ||
                Boolean(li.querySelector('input[type="checkbox"]:checked'));
              return `- [${checked ? 'x' : ' '}] ${convertNode(li).trim()}`;
            }
            return `- ${convertNode(li).trim()}`;
          })
          .join('\n');
        return `${items}\n\n`;
      }
      case 'ol': {
        const items = Array.from(el.children)
          .map((li, idx) => `${idx + 1}. ${convertNode(li).trim()}`)
          .join('\n');
        return `${items}\n\n`;
      }
      case 'li':
        return children;
      case 'table': {
        const rows = Array.from(el.querySelectorAll('tr'));
        if (rows.length === 0) return '';
        const mdRows = rows.map((row) => {
          const cells = Array.from(row.querySelectorAll('th, td')).map((cell) =>
            (cell.textContent ?? '').replace(/\|/g, '\\|').trim(),
          );
          return `| ${cells.join(' | ')} |`;
        });
        if (mdRows.length >= 1) {
          const colCount = rows[0]?.querySelectorAll('th, td').length ?? 1;
          const divider = `| ${Array(colCount).fill('---').join(' | ')} |`;
          mdRows.splice(1, 0, divider);
        }
        return `${mdRows.join('\n')}\n\n`;
      }
      default:
        return children;
    }
  }

  return Array.from(doc.body.childNodes)
    .map(convertNode)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function itemToMarkdown(item: MemoryItem, folderName?: string): string {
  const lines: string[] = [`# ${item.title || 'Untitled'}`, ''];
  const meta: string[] = [];
  meta.push(
    `- **Type**: ${item.kind === 'note' ? 'Note' : `Recall (${item.recallType ?? 'text'})`}`,
  );
  meta.push(`- **Created**: ${new Date(item.createdAt).toISOString()}`);
  meta.push(`- **Updated**: ${new Date(item.updatedAt).toISOString()}`);
  if (folderName) meta.push(`- **Folder**: ${folderName}`);
  if (item.tags.length > 0) meta.push(`- **Tags**: ${item.tags.map((t) => `#${t}`).join(', ')}`);
  if (item.source?.url)
    meta.push(`- **Source**: [${item.source.title || item.source.url}](${item.source.url})`);
  lines.push(...meta, '');

  if (item.kind === 'recall' && item.recallType === 'code') {
    lines.push(`\`\`\`${item.codeLanguage || ''}`);
    lines.push(item.contentText);
    lines.push('```', '');
  } else if (item.contentHtml) {
    lines.push(htmlToMarkdown(item.contentHtml), '');
  } else if (item.contentText) {
    lines.push(item.contentText, '');
  }

  if (item.caption) {
    lines.push(`*Caption:* ${item.caption}`, '');
  }
  if (item.personalComment) {
    lines.push(`> **Personal Note:** ${item.personalComment}`, '');
  }

  return lines.join('\n').trim() + '\n';
}

export function itemToPlainText(item: MemoryItem, folderName?: string): string {
  const lines: string[] = [
    item.title || 'Untitled',
    '='.repeat(Math.min(40, (item.title || 'Untitled').length)),
    '',
  ];
  if (folderName) lines.push(`Folder: ${folderName}`);
  if (item.tags.length > 0) lines.push(`Tags: ${item.tags.join(', ')}`);
  if (item.source?.url) lines.push(`Source: ${item.source.title} (${item.source.url})`);
  lines.push(`Updated: ${new Date(item.updatedAt).toLocaleString()}`, '');

  const body = item.contentText || htmlToPlainText(item.contentHtml);
  if (body) lines.push(body, '');
  if (item.caption) lines.push(`Caption: ${item.caption}`);
  if (item.personalComment) lines.push(`Notes: ${item.personalComment}`);

  return lines.join('\n').trim() + '\n';
}

export interface ValidatedBackupResult {
  valid: boolean;
  errors: string[];
  backup?: FloatNoteBackupV1;
}

export function validateBackupPayload(raw: unknown): ValidatedBackupResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Backup file must be a JSON object.'] };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'FloatNote') {
    errors.push('Invalid backup header: missing app="FloatNote".');
  }
  if (obj.formatVersion !== BACKUP_FORMAT_VERSION) {
    errors.push(`Unsupported backup formatVersion: ${String(obj.formatVersion)}.`);
  }
  if (!Array.isArray(obj.items)) {
    errors.push('Backup is missing an "items" array.');
  }
  if (!Array.isArray(obj.folders)) {
    errors.push('Backup is missing a "folders" array.');
  }
  if (obj.attachments !== undefined && !Array.isArray(obj.attachments)) {
    errors.push('Backup "attachments" field must be an array.');
  }
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const sanitizedFolders: Folder[] = [];
  for (const rawFolder of obj.folders as unknown[]) {
    if (!rawFolder || typeof rawFolder !== 'object') continue;
    const f = rawFolder as Record<string, unknown>;
    if (typeof f.id !== 'string' || typeof f.name !== 'string' || !f.name.trim()) continue;
    sanitizedFolders.push({
      id: f.id,
      name: f.name.trim().slice(0, 60),
      color: typeof f.color === 'string' ? f.color : undefined,
      sortOrder: typeof f.sortOrder === 'number' ? f.sortOrder : sanitizedFolders.length,
      createdAt: typeof f.createdAt === 'number' ? f.createdAt : Date.now(),
      updatedAt: typeof f.updatedAt === 'number' ? f.updatedAt : Date.now(),
    });
  }

  const sanitizedAttachments: SerializedAttachment[] = [];
  for (const rawAtt of (obj.attachments as unknown[] | undefined) ?? []) {
    if (!rawAtt || typeof rawAtt !== 'object') continue;
    const a = rawAtt as Record<string, unknown>;
    if (
      typeof a.id !== 'string' ||
      typeof a.mimeType !== 'string' ||
      typeof a.dataUrl !== 'string' ||
      !isSafeImageSrc(a.dataUrl)
    ) {
      continue;
    }
    sanitizedAttachments.push({
      id: a.id,
      mimeType: a.mimeType,
      fileName: typeof a.fileName === 'string' ? a.fileName : 'attachment',
      sizeBytes: typeof a.sizeBytes === 'number' ? a.sizeBytes : a.dataUrl.length,
      width: typeof a.width === 'number' ? a.width : undefined,
      height: typeof a.height === 'number' ? a.height : undefined,
      checksum: typeof a.checksum === 'string' ? a.checksum : a.id,
      dataUrl: a.dataUrl,
      createdAt: typeof a.createdAt === 'number' ? a.createdAt : Date.now(),
    });
  }

  const sanitizedItems: MemoryItem[] = [];
  for (const rawItem of obj.items as unknown[]) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const it = rawItem as Record<string, unknown>;
    if (typeof it.id !== 'string') continue;
    const kind = it.kind === 'recall' ? 'recall' : 'note';
    const rawHtml = typeof it.contentHtml === 'string' ? sanitizeHtml(it.contentHtml) : '';
    const rawText = typeof it.contentText === 'string' ? it.contentText : htmlToPlainText(rawHtml);

    let sourceObj: MemoryItem['source'] | undefined;
    if (it.source && typeof it.source === 'object') {
      const s = it.source as Record<string, unknown>;
      if (typeof s.url === 'string' && isSafeUrl(s.url, false)) {
        sourceObj = {
          url: s.url,
          title: typeof s.title === 'string' ? s.title : s.url,
          domain: typeof s.domain === 'string' ? s.domain : '',
          capturedAt: typeof s.capturedAt === 'number' ? s.capturedAt : Date.now(),
        };
      }
    }

    const remoteImageUrl =
      typeof it.remoteImageUrl === 'string' && isSafeImageSrc(it.remoteImageUrl)
        ? it.remoteImageUrl
        : undefined;

    sanitizedItems.push({
      id: it.id,
      kind,
      recallType:
        kind === 'recall' &&
        (it.recallType === 'text' ||
          it.recallType === 'link' ||
          it.recallType === 'image' ||
          it.recallType === 'screenshot' ||
          it.recallType === 'code')
          ? it.recallType
          : undefined,
      title: typeof it.title === 'string' ? it.title : 'Untitled',
      titleManual: Boolean(it.titleManual),
      contentHtml: rawHtml,
      contentText: rawText,
      codeLanguage: typeof it.codeLanguage === 'string' ? it.codeLanguage : undefined,
      caption: typeof it.caption === 'string' ? it.caption : undefined,
      personalComment: typeof it.personalComment === 'string' ? it.personalComment : undefined,
      folderId: typeof it.folderId === 'string' ? it.folderId : null,
      tags: Array.isArray(it.tags)
        ? it.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : [],
      isPinned: Boolean(it.isPinned),
      isFavorite: Boolean(it.isFavorite),
      isArchived: Boolean(it.isArchived),
      deletedAt: typeof it.deletedAt === 'number' ? it.deletedAt : null,
      createdAt: typeof it.createdAt === 'number' ? it.createdAt : Date.now(),
      updatedAt: typeof it.updatedAt === 'number' ? it.updatedAt : Date.now(),
      revision: typeof it.revision === 'number' && it.revision > 0 ? it.revision : 1,
      source: sourceObj,
      attachmentIds: Array.isArray(it.attachmentIds)
        ? it.attachmentIds.filter((a): a is string => typeof a === 'string')
        : [],
      remoteImageUrl,
      linkedItemIds: Array.isArray(it.linkedItemIds)
        ? it.linkedItemIds.filter((l): l is string => typeof l === 'string')
        : [],
    });
  }

  return {
    valid: true,
    errors: [],
    backup: {
      app: 'FloatNote',
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
      schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1,
      items: sanitizedItems,
      folders: sanitizedFolders,
      attachments: sanitizedAttachments,
      preferences:
        obj.preferences && typeof obj.preferences === 'object'
          ? (obj.preferences as FloatNoteBackupV1['preferences'])
          : undefined,
    },
  };
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    const chunks: string[] = [];
    for (let i = 0; i < bytes.byteLength; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      chunks.push(String.fromCharCode(...slice));
    }
    const base64 = btoa(chunks.join(''));
    return `data:${blob.type || 'application/octet-stream'};base64,${base64}`;
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
      reader.readAsDataURL(blob);
    });
  }
  throw new Error('Unable to serialize Blob in current runtime.');
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64Data] = dataUrl.split(',');
  if (!header || !base64Data) {
    throw new Error('Invalid data URL');
  }
  const mimeMatch = /data:([^;]+);base64/i.exec(header);
  const mimeType = mimeMatch?.[1] ?? 'application/octet-stream';
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function computeSimpleChecksum(dataUrl: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(dataUrl);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16);
  }
  let hash = 2166136261;
  for (let i = 0; i < dataUrl.length; i += 1) {
    hash ^= dataUrl.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}
