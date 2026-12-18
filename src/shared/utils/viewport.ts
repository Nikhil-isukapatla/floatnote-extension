import {
  DRAG_THRESHOLD_PX,
  LAUNCHER_DEFAULT_MARGIN_PX,
  LAUNCHER_SIZE_PX,
  MIN_PANEL_HEIGHT,
  MIN_PANEL_WIDTH,
} from '../constants/defaults';
import type { LauncherPosition, PanelDimensions, PanelPosition } from '../types/preferences';

export interface ViewportSize {
  width: number;
  height: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

export function hasExceededDragThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  threshold = DRAG_THRESHOLD_PX,
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) > threshold;
}

export function resolveLauncherCoords(
  pos: LauncherPosition,
  viewport: ViewportSize,
  size = LAUNCHER_SIZE_PX,
): { x: number; y: number } {
  const padding = 8;
  const maxX = Math.max(padding, viewport.width - size - padding);
  const maxY = Math.max(padding, viewport.height - size - padding);

  if (!pos.customized) {
    return {
      x: clampNumber(viewport.width - size - pos.marginX, padding, maxX),
      y: clampNumber(viewport.height - size - pos.marginY, padding, maxY),
    };
  }

  return {
    x: clampNumber(padding + pos.xRatio * (maxX - padding), padding, maxX),
    y: clampNumber(padding + pos.yRatio * (maxY - padding), padding, maxY),
  };
}

export function encodeLauncherPosition(
  x: number,
  y: number,
  viewport: ViewportSize,
  size = LAUNCHER_SIZE_PX,
): LauncherPosition {
  const padding = 8;
  const maxX = Math.max(padding, viewport.width - size - padding);
  const maxY = Math.max(padding, viewport.height - size - padding);
  const clampedX = clampNumber(x, padding, maxX);
  const clampedY = clampNumber(y, padding, maxY);

  const rangeX = Math.max(1, maxX - padding);
  const rangeY = Math.max(1, maxY - padding);

  return {
    xRatio: clampNumber((clampedX - padding) / rangeX, 0, 1),
    yRatio: clampNumber((clampedY - padding) / rangeY, 0, 1),
    marginX: LAUNCHER_DEFAULT_MARGIN_PX,
    marginY: LAUNCHER_DEFAULT_MARGIN_PX,
    customized: true,
  };
}

export function clampPanelBounds(
  position: PanelPosition | null,
  size: PanelDimensions,
  viewport: ViewportSize,
): { x: number; y: number; width: number; height: number } {
  const margin = 12;
  const maxAvailWidth = Math.max(280, viewport.width - margin * 2);
  const maxAvailHeight = Math.max(320, viewport.height - margin * 2);

  const width = clampNumber(size.width, Math.min(MIN_PANEL_WIDTH, maxAvailWidth), maxAvailWidth);
  const height = clampNumber(
    size.height,
    Math.min(MIN_PANEL_HEIGHT, maxAvailHeight),
    maxAvailHeight,
  );

  const defaultX = Math.max(margin, viewport.width - width - 20);
  const defaultY = Math.max(margin, viewport.height - height - 80);

  const rawX = position ? position.x : defaultX;
  const rawY = position ? position.y : defaultY;

  const maxX = Math.max(margin, viewport.width - width - margin);
  const maxY = Math.max(margin, viewport.height - height - margin);

  return {
    x: clampNumber(rawX, margin, maxX),
    y: clampNumber(rawY, margin, maxY),
    width,
    height,
  };
}

export function isDomainExcluded(hostnameOrUrl: string, excludedDomains: string[]): boolean {
  if (!hostnameOrUrl || excludedDomains.length === 0) return false;
  let hostname = hostnameOrUrl.trim().toLowerCase();
  try {
    if (hostname.includes('://')) {
      hostname = new URL(hostname).hostname.toLowerCase();
    }
  } catch {
    // keep raw string
  }
  const cleanHost = hostname.replace(/^www\./, '');

  return excludedDomains.some((entry) => {
    const pattern = entry
      .trim()
      .toLowerCase()
      .replace(/^www\./, '');
    if (!pattern) return false;
    if (pattern.startsWith('*.')) {
      const root = pattern.slice(2);
      return cleanHost === root || cleanHost.endsWith(`.${root}`);
    }
    return cleanHost === pattern || cleanHost.endsWith(`.${pattern}`);
  });
}

export function isRestrictedBrowserUrl(url: string): boolean {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('devtools://') ||
    url.startsWith('view-source:') ||
    url.startsWith('https://chrome.google.com/webstore') ||
    url.startsWith('https://chromewebstore.google.com')
  );
}
