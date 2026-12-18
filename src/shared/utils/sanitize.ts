import DOMPurify from 'dompurify';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'data:', 'blob:']);

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'mark',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'hr',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'colgroup',
  'col',
  'input',
  'label',
  'div',
];

const ALLOWED_ATTR = [
  'href',
  'target',
  'rel',
  'src',
  'alt',
  'title',
  'width',
  'height',
  'style',
  'class',
  'data-type',
  'data-checked',
  'data-color',
  'data-attachment-id',
  'type',
  'checked',
  'colspan',
  'rowspan',
];

const ALLOWED_TAGS_SET = new Set(ALLOWED_TAGS);
const ALLOWED_ATTR_SET = new Set(ALLOWED_ATTR);

export function sanitizeHtmlWithoutDom(dirtyHtml: string): string {
  if (!dirtyHtml) return '';

  // Remove dangerous block tags and their contents first
  let stripped = dirtyHtml
    .replace(
      /<\s*(script|style|iframe|object|embed|form|svg|math|link|meta|base)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi,
      '',
    )
    .replace(
      /<\s*(script|style|iframe|object|embed|form|svg|math|link|meta|base)\b[^>]*\/?>/gi,
      '',
    );

  // Filter tags and attributes against allowlists
  stripped = stripped.replace(
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g,
    (_full, slash: string, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS_SET.has(tag)) {
        return '';
      }
      if (slash === '/') {
        return `</${tag}>`;
      }

      const selfClosing = rawAttrs.trimEnd().endsWith('/');
      const keptAttrs: string[] = [];
      let hasSafeHref = false;

      const attrRegex =
        /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let match: RegExpExecArray | null;
      while ((match = attrRegex.exec(rawAttrs)) !== null) {
        const attrName = (match[1] ?? '').toLowerCase();
        if (!attrName || attrName.startsWith('on') || !ALLOWED_ATTR_SET.has(attrName)) {
          continue;
        }
        const attrVal = match[2] ?? match[3] ?? match[4] ?? '';

        if (attrName === 'href') {
          if (!isSafeUrl(attrVal, false)) continue;
          hasSafeHref = true;
        }
        if (attrName === 'src' && !isSafeImageSrc(attrVal)) {
          continue;
        }
        if (attrName === 'style' && /expression\s*\(|javascript:|url\s*\(/i.test(attrVal)) {
          continue;
        }

        const escapedVal = attrVal.replace(/"/g, '&quot;');
        keptAttrs.push(
          match[2] !== undefined || match[3] !== undefined || match[4] !== undefined
            ? `${attrName}="${escapedVal}"`
            : attrName,
        );
      }

      if (tag === 'a' && hasSafeHref) {
        if (!keptAttrs.some((a) => a.startsWith('target='))) keptAttrs.push('target="_blank"');
        if (!keptAttrs.some((a) => a.startsWith('rel='))) {
          keptAttrs.push('rel="noopener noreferrer"');
        }
      }

      const attrsStr = keptAttrs.length > 0 ? ` ${keptAttrs.join(' ')}` : '';
      return `<${tag}${attrsStr}${selfClosing ? ' /' : ''}>`;
    },
  );

  return stripped;
}

export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';

  const canUseDomPurify =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof DOMPurify?.sanitize === 'function';

  if (!canUseDomPurify) {
    return sanitizeHtmlWithoutDom(dirtyHtml);
  }

  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
  });

  // Ensure links and images only retain safe protocols
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'text/html');

    doc.querySelectorAll('a').forEach((anchor) => {
      const href = anchor.getAttribute('href') ?? '';
      if (!isSafeUrl(href, false)) {
        anchor.removeAttribute('href');
      } else {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');
      }
    });

    doc.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') ?? '';
      if (!isSafeImageSrc(src)) {
        img.removeAttribute('src');
      }
    });

    return doc.body.innerHTML;
  }

  return clean;
}

export function isSafeUrl(rawUrl: string, allowDataImage = false): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('floatnote-att://')) return true;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'data:') {
      return allowDataImage && /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(trimmed);
    }
    if (parsed.protocol === 'blob:') {
      return allowDataImage;
    }
    return ALLOWED_PROTOCOLS.has(parsed.protocol) && parsed.protocol !== 'data:';
  } catch {
    return false;
  }
}

export function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('floatnote-att://')) return true;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'blob:'
    );
  } catch {
    return false;
  }
}

export function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    url.hash = '';
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url.toString();
  } catch {
    return trimmed;
  }
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

export function htmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const blocks = doc.body.querySelectorAll('p, h1, h2, h3, h4, li, blockquote, pre, tr, div');
    if (blocks.length > 0) {
      const lines: string[] = [];
      blocks.forEach((el) => {
        if (el.parentElement && el.parentElement !== doc.body && el.tagName === 'DIV') return;
        const text = (el.textContent ?? '').trim();
        if (text) lines.push(text);
      });
      if (lines.length > 0) {
        return lines.join('\n').trim();
      }
    }
    return (doc.body.textContent ?? '').replace(/\s+\n/g, '\n').trim();
  }
  return html
    .replace(/<\/(p|div|li|h[1-6]|blockquote|pre|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function deriveTitleFromContent(contentText: string, fallback = 'Untitled Note'): string {
  const firstLine = contentText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return fallback;
  return firstLine.length > 80 ? `${firstLine.slice(0, 77).trimEnd()}...` : firstLine;
}
