import type { SortDirection, SortField } from './models';

export type ThemeMode = 'light' | 'dark' | 'system';
export type FontSizeScale = 'sm' | 'md' | 'lg';
export type DefaultCaptureBehavior = 'recall' | 'note' | 'ask';

export interface LauncherPosition {
  /** Normalized horizontal ratio [0, 1] relative to available drag range */
  xRatio: number;
  /** Normalized vertical ratio [0, 1] relative to available drag range */
  yRatio: number;
  /** Pixel offset from viewport right when using default bottom-right anchor */
  marginX: number;
  marginY: number;
  customized: boolean;
}

export interface PanelDimensions {
  width: number;
  height: number;
}

export interface PanelPosition {
  x: number;
  y: number;
}

export interface Preferences {
  schemaVersion: number;
  theme: ThemeMode;
  fontSize: FontSizeScale;
  floatingIconVisible: boolean;
  floatingIconPosition: LauncherPosition;
  defaultPanelSize: PanelDimensions;
  panelPosition: PanelPosition | null;
  excludedDomains: string[];
  defaultCaptureBehavior: DefaultCaptureBehavior;
  autoSourceMetadata: boolean;
  defaultSort: SortField;
  defaultSortDirection: SortDirection;
  recallViewMode: 'list' | 'grid';
  onboardingCompleted: boolean;
}

export interface SyncPulse {
  seq: number;
  originClientId: string;
  timestamp: number;
  reason: 'item' | 'folder' | 'attachment' | 'import' | 'reset';
  itemIds?: string[];
}
