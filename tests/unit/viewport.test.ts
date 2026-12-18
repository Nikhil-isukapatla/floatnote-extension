import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '../../src/shared/constants/defaults';
import {
  clampPanelBounds,
  encodeLauncherPosition,
  hasExceededDragThreshold,
  isDomainExcluded,
  isRestrictedBrowserUrl,
  resolveLauncherCoords,
} from '../../src/shared/utils/viewport';

describe('Viewport clamping, drag thresholds & domain exclusions', () => {
  it('distinguishes clicks from drags cleanly', () => {
    expect(hasExceededDragThreshold(100, 100, 102, 103)).toBe(false);
    expect(hasExceededDragThreshold(100, 100, 110, 110)).toBe(true);
  });

  it('resolves bottom-right default launcher and persists clamped custom coordinates', () => {
    const vp = { width: 1280, height: 800 };
    const defaultPos = resolveLauncherCoords(DEFAULT_PREFERENCES.floatingIconPosition, vp);
    expect(defaultPos.x).toBe(1280 - 46 - 24);
    expect(defaultPos.y).toBe(800 - 46 - 24);

    const encoded = encodeLauncherPosition(200, 150, vp);
    expect(encoded.customized).toBe(true);

    // On a smaller viewport, coordinates must remain inside screen boundaries
    const smallVp = { width: 420, height: 500 };
    const clamped = resolveLauncherCoords(encoded, smallVp);
    expect(clamped.x).toBeGreaterThanOrEqual(8);
    expect(clamped.y).toBeGreaterThanOrEqual(8);
    expect(clamped.x).toBeLessThanOrEqual(smallVp.width - 46 - 8);
    expect(clamped.y).toBeLessThanOrEqual(smallVp.height - 46 - 8);
  });

  it('clamps floating panel size (400x580 default) onto small viewports', () => {
    const bounds = clampPanelBounds(null, { width: 400, height: 580 }, { width: 360, height: 500 });
    expect(bounds.width).toBeLessThanOrEqual(336);
    expect(bounds.height).toBeLessThanOrEqual(476);
    expect(bounds.x).toBeGreaterThanOrEqual(12);
    expect(bounds.y).toBeGreaterThanOrEqual(12);
  });

  it('matches excluded domains including subdomains and wildcards', () => {
    const excluded = ['chase.com', '*.internal.corp'];
    expect(isDomainExcluded('https://www.chase.com/login', excluded)).toBe(true);
    expect(isDomainExcluded('secure.chase.com', excluded)).toBe(true);
    expect(isDomainExcluded('app.internal.corp', excluded)).toBe(true);
    expect(isDomainExcluded('github.com', excluded)).toBe(false);
  });

  it('identifies Chrome restricted URLs accurately', () => {
    expect(isRestrictedBrowserUrl('chrome://extensions')).toBe(true);
    expect(isRestrictedBrowserUrl('https://chromewebstore.google.com/detail/xyz')).toBe(true);
    expect(isRestrictedBrowserUrl('https://react.dev/reference')).toBe(false);
  });
});
