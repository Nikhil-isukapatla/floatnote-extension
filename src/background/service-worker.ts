import { isQuotaExceededError } from '../shared/storage/db';
import { emitSyncPulse, getPreferences } from '../shared/storage/preferences';
import {
  ConflictError,
  defaultRepository,
  NotFoundError,
  ValidationError,
} from '../shared/storage/repository';
import type { BackgroundToTabEvent, RpcRequest, RpcResponse } from '../shared/types/messages';
import { blobToDataUrl, computeSimpleChecksum } from '../shared/utils/export';
import {
  deriveTitleFromContent,
  extractDomain,
  isSafeImageSrc,
  isSafeUrl,
} from '../shared/utils/sanitize';
import { isRestrictedBrowserUrl } from '../shared/utils/viewport';

const MENU_ROOT = 'floatnote-root';
const MENU_SAVE_RECALL_TEXT = 'floatnote-save-recall-text';
const MENU_SAVE_NEW_NOTE = 'floatnote-save-new-note';
const MENU_SAVE_CODE = 'floatnote-save-code';
const MENU_SAVE_IMAGE = 'floatnote-save-image';
const MENU_SAVE_LINK = 'floatnote-save-link';

const MAX_REMOTE_IMAGE_BYTES = 8 * 1024 * 1024;

function setupContextMenus(): void {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ROOT,
      title: 'FloatNote',
      contexts: ['selection', 'image', 'page', 'link'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_RECALL_TEXT,
      parentId: MENU_ROOT,
      title: 'Save selection to Recall',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_NEW_NOTE,
      parentId: MENU_ROOT,
      title: 'Save selection as New Note',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_CODE,
      parentId: MENU_ROOT,
      title: 'Save selection as Code Snippet',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_IMAGE,
      parentId: MENU_ROOT,
      title: 'Save image to Recall',
      contexts: ['image'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_LINK,
      parentId: MENU_ROOT,
      title: 'Save page / link to Recall',
      contexts: ['page', 'link'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
});

async function sendTabEvent(tabId: number | undefined, event: BackgroundToTabEvent): Promise<void> {
  if (tabId === undefined) return;
  try {
    await chrome.tabs.sendMessage(tabId, event);
  } catch {
    // Tab might be restricted (chrome://) or without injected script yet
  }
}

async function fetchImageAsDataUrl(
  imageUrl: string,
): Promise<{ dataUrl: string; mimeType: string } | null> {
  if (!isSafeImageSrc(imageUrl)) return null;
  if (imageUrl.startsWith('data:image/')) {
    const mimeMatch = /^data:(image\/[a-z0-9+.-]+);base64,/i.exec(imageUrl);
    return { dataUrl: imageUrl, mimeType: mimeMatch?.[1] ?? 'image/png' };
  }
  try {
    const response = await fetch(imageUrl, { credentials: 'omit', mode: 'cors' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const blob = await response.blob();
    if (blob.size > MAX_REMOTE_IMAGE_BYTES) return null;
    const dataUrl = await blobToDataUrl(blob);
    return { dataUrl, mimeType: blob.type || contentType };
  } catch {
    // Graceful fallback when CORS or site access rules prevent fetching image bytes
    return null;
  }
}

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    void (async () => {
      const prefs = await getPreferences();
      const sourceUrl = info.pageUrl || tab?.url || '';
      const sourceTitle = tab?.title || sourceUrl || 'Webpage';
      const sourceMeta =
        prefs.autoSourceMetadata && isSafeUrl(sourceUrl, false)
          ? {
              url: sourceUrl,
              title: sourceTitle,
              domain: extractDomain(sourceUrl),
              capturedAt: Date.now(),
            }
          : undefined;

      if (info.menuItemId === MENU_SAVE_RECALL_TEXT && info.selectionText) {
        const text = info.selectionText.trim();
        if (!text) return;
        const created = await defaultRepository.createItem({
          kind: 'recall',
          recallType: 'text',
          title: deriveTitleFromContent(text, 'Saved Snippet'),
          titleManual: false,
          contentHtml: `<p>${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`,
          contentText: text,
          folderId: null,
          tags: [],
          isPinned: false,
          isFavorite: false,
          isArchived: false,
          source: sourceMeta,
          attachmentIds: [],
          linkedItemIds: [],
        });
        await emitSyncPulse('background', 'item', [created.id]);
        await sendTabEvent(tab?.id, {
          type: 'SHOW_CAPTURE_TOAST',
          message: 'Saved highlight to Recall',
          itemId: created.id,
          kind: 'recall',
        });
      } else if (info.menuItemId === MENU_SAVE_NEW_NOTE && info.selectionText) {
        const text = info.selectionText.trim();
        if (!text) return;
        const escaped = text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const sourceFooter = sourceMeta
          ? `<p></p><blockquote><p>Captured from <a href="${sourceMeta.url}">${sourceMeta.title.replace(/</g, '&lt;')}</a></p></blockquote>`
          : '';
        const created = await defaultRepository.createItem({
          kind: 'note',
          title: deriveTitleFromContent(text, 'Web Note'),
          titleManual: false,
          contentHtml: `<p>${escaped}</p>${sourceFooter}`,
          contentText: text,
          folderId: null,
          tags: [],
          isPinned: false,
          isFavorite: false,
          isArchived: false,
          source: sourceMeta,
          attachmentIds: [],
          linkedItemIds: [],
        });
        await emitSyncPulse('background', 'item', [created.id]);
        await sendTabEvent(tab?.id, {
          type: 'SHOW_CAPTURE_TOAST',
          message: 'Saved selection as a new Note',
          itemId: created.id,
          kind: 'note',
        });
      } else if (info.menuItemId === MENU_SAVE_CODE && info.selectionText) {
        const code = info.selectionText;
        const created = await defaultRepository.createItem({
          kind: 'recall',
          recallType: 'code',
          title: sourceMeta?.title
            ? `Code from ${sourceMeta.domain || sourceMeta.title}`
            : 'Code Snippet',
          titleManual: true,
          contentHtml: '',
          contentText: code,
          codeLanguage: 'plaintext',
          folderId: null,
          tags: ['code'],
          isPinned: false,
          isFavorite: false,
          isArchived: false,
          source: sourceMeta,
          attachmentIds: [],
          linkedItemIds: [],
        });
        await emitSyncPulse('background', 'item', [created.id]);
        await sendTabEvent(tab?.id, {
          type: 'SHOW_CAPTURE_TOAST',
          message: 'Saved code snippet to Recall',
          itemId: created.id,
          kind: 'recall',
        });
      } else if (info.menuItemId === MENU_SAVE_IMAGE && info.srcUrl) {
        const attachmentIds: string[] = [];
        const remoteImageUrl: string | undefined = isSafeImageSrc(info.srcUrl)
          ? info.srcUrl
          : undefined;
        const fetched = await fetchImageAsDataUrl(info.srcUrl);
        if (fetched) {
          const checksum = await computeSimpleChecksum(fetched.dataUrl);
          const att = await defaultRepository.saveAttachment({
            mimeType: fetched.mimeType,
            fileName: 'captured-image',
            sizeBytes: fetched.dataUrl.length,
            checksum,
            dataUrl: fetched.dataUrl,
          });
          attachmentIds.push(att.id);
        }

        const created = await defaultRepository.createItem({
          kind: 'recall',
          recallType: 'image',
          title: sourceMeta?.title
            ? `Image from ${sourceMeta.domain || sourceMeta.title}`
            : 'Saved Image',
          titleManual: true,
          contentHtml: '',
          contentText: sourceMeta?.title || info.srcUrl,
          caption: fetched
            ? undefined
            : 'Saved image URL (cross-origin preview restricted from local copy)',
          folderId: null,
          tags: [],
          isPinned: false,
          isFavorite: false,
          isArchived: false,
          source: sourceMeta,
          attachmentIds,
          remoteImageUrl,
          linkedItemIds: [],
        });
        await emitSyncPulse('background', 'item', [created.id]);
        await sendTabEvent(tab?.id, {
          type: 'SHOW_CAPTURE_TOAST',
          message: fetched
            ? 'Saved image to Recall'
            : 'Saved image link to Recall (CORS protected)',
          itemId: created.id,
          kind: 'recall',
        });
      } else if (info.menuItemId === MENU_SAVE_LINK) {
        const linkUrl = info.linkUrl || sourceUrl;
        if (!isSafeUrl(linkUrl, false)) return;
        const linkTitle = info.linkUrl ? extractDomain(linkUrl) || linkUrl : sourceTitle;
        const created = await defaultRepository.createItem({
          kind: 'recall',
          recallType: 'link',
          title: linkTitle,
          titleManual: true,
          contentHtml: '',
          contentText: `${linkTitle}\n${linkUrl}`,
          folderId: null,
          tags: [],
          isPinned: false,
          isFavorite: false,
          isArchived: false,
          source: {
            url: linkUrl,
            title: linkTitle,
            domain: extractDomain(linkUrl),
            capturedAt: Date.now(),
          },
          attachmentIds: [],
          linkedItemIds: [],
        });
        await emitSyncPulse('background', 'item', [created.id]);
        await sendTabEvent(tab?.id, {
          type: 'SHOW_CAPTURE_TOAST',
          message: 'Saved link to Recall',
          itemId: created.id,
          kind: 'recall',
        });
      }
    })();
  });
}

if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener((command) => {
    void (async () => {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id || !activeTab.url || isRestrictedBrowserUrl(activeTab.url)) {
        // Fallback: open dedicated workspace on restricted browser pages
        await chrome.tabs.create({ url: chrome.runtime.getURL('workspace.html') });
        return;
      }

      if (command === 'toggle-floatnote') {
        await sendTabEvent(activeTab.id, { type: 'TOGGLE_PANEL' });
      } else if (command === 'quick-new-note') {
        await sendTabEvent(activeTab.id, { type: 'OPEN_NEW_NOTE' });
      } else if (command === 'capture-selection') {
        await sendTabEvent(activeTab.id, { type: 'CAPTURE_SELECTION_TRIGGER' });
      }
    })();
  });
}

function isValidRpcRequest(msg: unknown): msg is RpcRequest {
  if (!msg || typeof msg !== 'object') return false;
  const obj = msg as Record<string, unknown>;
  return typeof obj.type === 'string' && obj.type.length > 0;
}

async function handleRpc(
  req: RpcRequest,
  sender: chrome.runtime.MessageSender,
): Promise<RpcResponse> {
  try {
    switch (req.type) {
      case 'PING':
        return { ok: true, data: 'pong' };
      case 'LIST_ALL_DATA':
        return { ok: true, data: await defaultRepository.listAllData() };
      case 'GET_ITEM':
        return { ok: true, data: await defaultRepository.getItem(req.id) };
      case 'CREATE_ITEM': {
        const item = await defaultRepository.createItem(req.input);
        await emitSyncPulse(req.originClientId, 'item', [item.id]);
        return { ok: true, data: item };
      }
      case 'UPDATE_ITEM': {
        const item = await defaultRepository.updateItem(req.input);
        await emitSyncPulse(req.originClientId, 'item', [item.id]);
        return { ok: true, data: item };
      }
      case 'SOFT_DELETE_ITEM': {
        const item = await defaultRepository.softDeleteItem(req.id);
        await emitSyncPulse(req.originClientId, 'item', [req.id]);
        return { ok: true, data: item };
      }
      case 'RESTORE_ITEM': {
        const item = await defaultRepository.restoreItem(req.id);
        await emitSyncPulse(req.originClientId, 'item', [req.id]);
        return { ok: true, data: item };
      }
      case 'PERMANENT_DELETE_ITEM':
        await defaultRepository.permanentDeleteItem(req.id);
        await emitSyncPulse(req.originClientId, 'item', [req.id]);
        return { ok: true, data: null };
      case 'EMPTY_TRASH': {
        const count = await defaultRepository.emptyTrash();
        await emitSyncPulse(req.originClientId, 'item');
        return { ok: true, data: count };
      }
      case 'DUPLICATE_ITEM': {
        const dup = await defaultRepository.duplicateItem(req.id);
        await emitSyncPulse(req.originClientId, 'item', [dup.id]);
        return { ok: true, data: dup };
      }
      case 'LINK_ITEMS':
        await defaultRepository.linkItems(req.sourceId, req.targetId);
        await emitSyncPulse(req.originClientId, 'item', [req.sourceId, req.targetId]);
        return { ok: true, data: null };
      case 'UNLINK_ITEMS':
        await defaultRepository.unlinkItems(req.sourceId, req.targetId);
        await emitSyncPulse(req.originClientId, 'item', [req.sourceId, req.targetId]);
        return { ok: true, data: null };
      case 'CREATE_FOLDER': {
        const folder = await defaultRepository.createFolder(req.name, req.color);
        await emitSyncPulse(req.originClientId, 'folder');
        return { ok: true, data: folder };
      }
      case 'RENAME_FOLDER': {
        const folder = await defaultRepository.renameFolder(req.id, req.name);
        await emitSyncPulse(req.originClientId, 'folder');
        return { ok: true, data: folder };
      }
      case 'DELETE_FOLDER':
        await defaultRepository.deleteFolder(req.id);
        await emitSyncPulse(req.originClientId, 'folder');
        return { ok: true, data: null };
      case 'SAVE_DRAFT':
        await defaultRepository.saveDraft(req.draft);
        return { ok: true, data: null };
      case 'GET_DRAFT':
        return { ok: true, data: await defaultRepository.getDraft(req.itemId) };
      case 'DELETE_DRAFT':
        await defaultRepository.deleteDraft(req.itemId);
        return { ok: true, data: null };
      case 'SAVE_ATTACHMENT':
        return { ok: true, data: await defaultRepository.saveAttachment(req.attachment) };
      case 'GET_ATTACHMENT':
        return { ok: true, data: await defaultRepository.getAttachmentSerialized(req.id) };
      case 'ADD_SEARCH_HISTORY':
        await defaultRepository.addSearchHistory(req.query);
        return { ok: true, data: null };
      case 'CLEAR_SEARCH_HISTORY':
        await defaultRepository.clearSearchHistory();
        return { ok: true, data: null };
      case 'GET_STORAGE_STATS':
        return { ok: true, data: await defaultRepository.getStorageStats() };
      case 'CAPTURE_VISIBLE_TAB': {
        const windowId = sender.tab?.windowId ?? chrome.windows.WINDOW_ID_CURRENT;
        try {
          const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
          return { ok: true, data: dataUrl };
        } catch (err) {
          return {
            ok: false,
            error: {
              code: 'PERMISSION_DENIED',
              message:
                err instanceof Error
                  ? `${err.message}. Grant optional screenshot host access in Settings or capture from the toolbar popup.`
                  : 'Screenshot permission denied.',
            },
          };
        }
      }
      case 'EXPORT_BACKUP':
        return { ok: true, data: await defaultRepository.exportBackup() };
      case 'IMPORT_BACKUP': {
        const res = await defaultRepository.importBackup(req.payload, req.mode);
        await emitSyncPulse('import', 'import');
        return { ok: true, data: res };
      }
      case 'DELETE_ALL_DATA':
        await defaultRepository.deleteAllData();
        await emitSyncPulse(req.originClientId, 'reset');
        return { ok: true, data: null };
      case 'OPEN_WORKSPACE': {
        const url = chrome.runtime.getURL(
          req.itemId ? `workspace.html?item=${encodeURIComponent(req.itemId)}` : 'workspace.html',
        );
        await chrome.tabs.create({ url });
        return { ok: true, data: null };
      }
      case 'OPEN_OPTIONS':
        await chrome.runtime.openOptionsPage();
        return { ok: true, data: null };
      default:
        return {
          ok: false,
          error: { code: 'VALIDATION', message: 'Unknown RPC action.' },
        };
    }
  } catch (err) {
    if (err instanceof ConflictError) {
      return {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: err.message,
          details: {
            latestItem: err.latestItem,
            attemptedRevision: err.attemptedRevision,
          },
        },
      };
    }
    if (err instanceof NotFoundError) {
      return { ok: false, error: { code: 'NOT_FOUND', message: err.message } };
    }
    if (err instanceof ValidationError) {
      return { ok: false, error: { code: 'VALIDATION', message: err.message } };
    }
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        error: {
          code: 'QUOTA_EXCEEDED',
          message: 'Browser storage quota exceeded. Free up space in Trash or export a backup.',
        },
      };
    }
    return {
      ok: false,
      error: {
        code: 'INTERNAL',
        message: err instanceof Error ? err.message : 'Unexpected storage error.',
      },
    };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    return false;
  }
  if (!isValidRpcRequest(message)) {
    return false;
  }
  void handleRpc(message, sender).then(sendResponse);
  return true;
});
