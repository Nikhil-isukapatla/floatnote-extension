import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import {
  getCachedAttachmentDataUrl,
  resolveAttachmentDataUrl,
} from '../../shared/storage/attachmentCache';
import { isSafeImageSrc } from '../../shared/utils/sanitize';

interface AttachmentImageProps {
  attachmentId?: string;
  remoteUrl?: string;
  alt?: string;
  className?: string;
}

export const AttachmentImage: React.FC<AttachmentImageProps> = ({
  attachmentId,
  remoteUrl,
  alt = 'Saved image',
  className = 'max-h-48 w-full rounded-lg object-cover border border-fn-border',
}) => {
  const [src, setSrc] = useState<string | null>(() => {
    if (attachmentId) {
      const cached = getCachedAttachmentDataUrl(attachmentId);
      if (cached) return cached;
    }
    if (!attachmentId && remoteUrl && isSafeImageSrc(remoteUrl)) {
      return remoteUrl;
    }
    return null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!attachmentId) {
      if (remoteUrl && isSafeImageSrc(remoteUrl)) {
        setSrc(remoteUrl);
      } else {
        setFailed(true);
      }
      return;
    }

    const cached = getCachedAttachmentDataUrl(attachmentId);
    if (cached) {
      setSrc(cached);
      return;
    }

    void resolveAttachmentDataUrl(attachmentId).then((resolved) => {
      if (!active) return;
      if (resolved) {
        setSrc(resolved);
      } else if (remoteUrl && isSafeImageSrc(remoteUrl)) {
        setSrc(remoteUrl);
      } else {
        setFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [attachmentId, remoteUrl]);

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-fn-border bg-fn-bgSecondary p-4 text-center text-xs text-fn-textSecondary">
        <ImageOff className="h-5 w-5 opacity-60" />
        <span>Image preview unavailable (cross-origin or removed)</span>
      </div>
    );
  }

  if (!src) {
    return (
      <div className="h-28 w-full animate-pulse rounded-lg border border-fn-border bg-fn-bgSecondary" />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => {
        if (remoteUrl && src !== remoteUrl && isSafeImageSrc(remoteUrl)) {
          setSrc(remoteUrl);
        } else {
          setFailed(true);
        }
      }}
    />
  );
};
