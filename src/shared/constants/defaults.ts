import type { Preferences } from '../types/preferences';

export const APP_NAME = 'FloatNote';
export const APP_TAGLINE = 'Capture anything. Remember everything. Never leave your tab.';

export const DB_NAME = 'floatnote_memory_db';
export const DB_SCHEMA_VERSION = 1;
export const PREFS_STORAGE_KEY = 'floatnote_preferences_v1';
export const SYNC_PULSE_STORAGE_KEY = 'floatnote_sync_pulse_v1';

export const LAUNCHER_SIZE_PX = 46;
export const LAUNCHER_DEFAULT_MARGIN_PX = 24;
export const DRAG_THRESHOLD_PX = 5;

export const DEFAULT_PANEL_WIDTH = 400;
export const DEFAULT_PANEL_HEIGHT = 580;
export const MIN_PANEL_WIDTH = 320;
export const MIN_PANEL_HEIGHT = 380;

export const AUTO_SAVE_DEBOUNCE_MS = 450;

export const THEME_TOKENS = {
  light: {
    bg: '#FFFEFA',
    bgSecondary: '#F5F5F7',
    text: '#1C1C1E',
    textSecondary: '#71717A',
    accent: '#EAB308',
    accentHover: '#CA8A04',
    border: '#E5E7EB',
    danger: '#DC2626',
  },
  dark: {
    bg: '#18181B',
    bgSecondary: '#27272A',
    text: '#FAFAFA',
    textSecondary: '#A1A1AA',
    accent: '#FACC15',
    accentHover: '#EAB308',
    border: '#3F3F46',
    danger: '#EF4444',
  },
} as const;

export const DEFAULT_PREFERENCES: Preferences = {
  schemaVersion: 1,
  theme: 'system',
  fontSize: 'md',
  floatingIconVisible: true,
  floatingIconPosition: {
    xRatio: 1,
    yRatio: 1,
    marginX: LAUNCHER_DEFAULT_MARGIN_PX,
    marginY: LAUNCHER_DEFAULT_MARGIN_PX,
    customized: false,
  },
  defaultPanelSize: {
    width: DEFAULT_PANEL_WIDTH,
    height: DEFAULT_PANEL_HEIGHT,
  },
  panelPosition: null,
  excludedDomains: [],
  defaultCaptureBehavior: 'recall',
  autoSourceMetadata: true,
  defaultSort: 'updatedAt',
  defaultSortDirection: 'desc',
  recallViewMode: 'list',
  onboardingCompleted: false,
};

export const SUGGESTED_COLLECTIONS = [
  { name: 'College', color: '#3B82F6' },
  { name: 'Development', color: '#8B5CF6' },
  { name: 'Research', color: '#10B981' },
  { name: 'Work', color: '#F59E0B' },
  { name: 'Personal', color: '#EC4899' },
  { name: 'Business ideas', color: '#EAB308' },
  { name: 'Important links', color: '#06B6D4' },
] as const;

export const EDITOR_TEXT_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Charcoal', value: '#1C1C1E' },
  { label: 'Slate', value: '#71717A' },
  { label: 'Amber', value: '#CA8A04' },
  { label: 'Crimson', value: '#DC2626' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Cobalt', value: '#2563EB' },
  { label: 'Violet', value: '#7C3AED' },
] as const;

export const EDITOR_HIGHLIGHT_COLORS = [
  { label: 'None', value: '' },
  { label: 'Warm Yellow', value: '#FEF08A' },
  { label: 'Soft Amber', value: '#FDE68A' },
  { label: 'Mint', value: '#BBF7D0' },
  { label: 'Sky', value: '#BAE6FD' },
  { label: 'Lavender', value: '#DDD6FE' },
  { label: 'Rose', value: '#FECDD3' },
] as const;

export const CODE_LANGUAGES = [
  'plaintext',
  'typescript',
  'javascript',
  'python',
  'html',
  'css',
  'json',
  'bash',
  'sql',
  'go',
  'rust',
  'java',
  'markdown',
] as const;

export const KEYBOARD_SHORTCUTS = [
  {
    id: 'toggle-floatnote',
    label: 'Toggle floating FloatNote panel',
    defaultKeys: 'Alt + Shift + N',
    scope: 'Chrome global shortcut (customizable at chrome://extensions/shortcuts)',
  },
  {
    id: 'quick-new-note',
    label: 'Create new note instantly',
    defaultKeys: 'Alt + Shift + M',
    scope: 'Chrome global shortcut',
  },
  {
    id: 'capture-selection',
    label: 'Save selected text to Recall',
    defaultKeys: 'Alt + Shift + S',
    scope: 'Chrome global shortcut',
  },
  {
    id: '_execute_action',
    label: 'Open toolbar popup fallback',
    defaultKeys: 'Alt + Shift + F',
    scope: 'Chrome global shortcut',
  },
  {
    id: 'in-app-search',
    label: 'Open global search',
    defaultKeys: 'Ctrl/Cmd + K',
    scope: 'Inside FloatNote panel & Workspace',
  },
  {
    id: 'in-app-new-note',
    label: 'New note',
    defaultKeys: 'Ctrl/Cmd + Alt + N',
    scope: 'Inside FloatNote panel & Workspace',
  },
  {
    id: 'in-app-save',
    label: 'Flush save immediately',
    defaultKeys: 'Ctrl/Cmd + S',
    scope: 'Inside Note editor',
  },
  {
    id: 'in-app-close',
    label: 'Close / Minimize panel',
    defaultKeys: 'Escape',
    scope: 'Inside floating panel',
  },
] as const;
