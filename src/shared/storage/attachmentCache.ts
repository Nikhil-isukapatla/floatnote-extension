import { storageClient } from './client';

const attachmentDataCache = new Map<string, string>();

export async function resolveAttachmentDataUrl(attachmentId: string): Promise<string | null> {
  const cached = attachmentDataCache.get(attachmentId);
  if (cached) return cached;
  const record = await storageClient.getAttachment(attachmentId);
  if (!record?.dataUrl) return null;
  if (attachmentDataCache.size > 100) {
    const firstKey = attachmentDataCache.keys().next().value;
    if (firstKey) attachmentDataCache.delete(firstKey);
  }
  attachmentDataCache.set(attachmentId, record.dataUrl);
  return record.dataUrl;
}

export function getCachedAttachmentDataUrl(attachmentId: string): string | undefined {
  return attachmentDataCache.get(attachmentId);
}
