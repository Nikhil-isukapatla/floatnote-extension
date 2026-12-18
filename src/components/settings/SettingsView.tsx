import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Keyboard,
  Lock,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_PREFERENCES, KEYBOARD_SHORTCUTS } from '../../shared/constants/defaults';
import { storageClient } from '../../shared/storage/client';
import type { StorageStats } from '../../shared/types/models';
import { itemToMarkdown, itemToPlainText } from '../../shared/utils/export';
import { formatBytes, triggerFileDownload } from '../../shared/utils/format';
import { useFloatNoteStore } from '../../store/useFloatNoteStore';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const SettingsView: React.FC<{ onReplayOnboarding?: () => void }> = ({
  onReplayOnboarding,
}) => {
  const preferences = useFloatNoteStore((s) => s.preferences);
  const items = useFloatNoteStore((s) => s.items);
  const folders = useFloatNoteStore((s) => s.folders);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);
  const resetPreferences = useFloatNoteStore((s) => s.resetPreferences);
  const deleteAllData = useFloatNoteStore((s) => s.deleteAllData);
  const refreshFromStorage = useFloatNoteStore((s) => s.refreshFromStorage);
  const showToast = useFloatNoteStore((s) => s.showToast);

  const [domainInput, setDomainInput] = useState('');
  const [importMode, setImportMode] = useState<'skip' | 'duplicate' | 'overwrite'>('skip');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [hasOptionalHostPerm, setHasOptionalHostPerm] = useState<boolean | null>(null);
  const [confirmResetPrefs, setConfirmResetPrefs] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void storageClient
      .getStorageStats()
      .then(setStats)
      .catch(() => {});
    if (typeof chrome !== 'undefined' && chrome.permissions?.contains) {
      chrome.permissions.contains({ origins: ['<all_urls>'] }, (granted) => {
        setHasOptionalHostPerm(granted);
      });
    }
  }, [items.length]);

  const toggleOptionalHostPermission = async () => {
    if (typeof chrome === 'undefined' || !chrome.permissions) {
      showToast('Permission management is available from extension settings/popup.', 'info');
      return;
    }
    try {
      if (hasOptionalHostPerm) {
        const removed = await chrome.permissions.remove({ origins: ['<all_urls>'] });
        if (removed) setHasOptionalHostPerm(false);
      } else {
        const granted = await chrome.permissions.request({ origins: ['<all_urls>'] });
        setHasOptionalHostPerm(granted);
        showToast(
          granted ? 'Granted optional screenshot host permission' : 'Permission request declined',
          granted ? 'success' : 'info',
        );
      }
    } catch {
      showToast(
        'Chrome requires opening Extension Options or Toolbar Popup to grant optional permissions.',
        'info',
      );
    }
  };

  const addExcludedDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = domainInput
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!cleaned) return;
    if (!preferences.excludedDomains.includes(cleaned)) {
      void updatePreferences({
        excludedDomains: [...preferences.excludedDomains, cleaned],
      });
    }
    setDomainInput('');
  };

  const handleExportBackup = async () => {
    try {
      const backup = await storageClient.exportBackup();
      backup.preferences = preferences;
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerFileDownload(
        JSON.stringify(backup, null, 2),
        `floatnote-backup-${dateStr}.json`,
        'application/json;charset=utf-8',
      );
      showToast('Exported complete JSON backup with attachments', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const handleExportAllMarkdown = () => {
    const active = items.filter((i) => i.deletedAt === null);
    if (active.length === 0) {
      showToast('No items to export', 'info');
      return;
    }
    const content = active
      .map((item) => {
        const fName = folders.find((f) => f.id === item.folderId)?.name;
        return itemToMarkdown(item, fName);
      })
      .join('\n---\n\n');
    triggerFileDownload(content, 'floatnote-all-notes.md', 'text/markdown;charset=utf-8');
    showToast(`Exported ${active.length} item(s) as Markdown`, 'success');
  };

  const handleExportAllText = () => {
    const active = items.filter((i) => i.deletedAt === null);
    if (active.length === 0) {
      showToast('No items to export', 'info');
      return;
    }
    const content = active
      .map((item) => {
        const fName = folders.find((f) => f.id === item.folderId)?.name;
        return itemToPlainText(item, fName);
      })
      .join('\n----------------------------------------\n\n');
    triggerFileDownload(content, 'floatnote-all-notes.txt', 'text/plain;charset=utf-8');
    showToast(`Exported ${active.length} item(s) as Plain Text`, 'success');
  };

  const handleImportFile = async (file: File) => {
    setImportFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const result = await storageClient.importBackup(parsed, importMode);
      await refreshFromStorage();
      const summary = `Imported ${result.importedItems} item(s), ${result.duplicatedItems} duplicated, ${result.skippedItems} skipped, ${result.importedFolders} folder(s), ${result.importedAttachments} attachment(s).`;
      setImportFeedback(summary);
      showToast('Backup imported successfully', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid backup file.';
      setImportFeedback(`Import failed: ${msg}`);
      showToast('Import validation failed', 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto fn-scrollbar bg-fn-bg p-3.5 space-y-5 text-xs text-fn-text">
      {/* Appearance */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
          Appearance
        </h3>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['light', 'Light', <Sun key="l" className="h-3.5 w-3.5" />],
              ['dark', 'Dark', <Moon key="d" className="h-3.5 w-3.5" />],
              ['system', 'System', <Monitor key="s" className="h-3.5 w-3.5" />],
            ] as const
          ).map(([val, label, icon]) => (
            <button
              key={val}
              type="button"
              onClick={() => void updatePreferences({ theme: val })}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 font-medium transition-colors ${
                preferences.theme === val
                  ? 'border-fn-accent bg-fn-accent/15 text-fn-text'
                  : 'border-fn-border bg-fn-bgSecondary/60 text-fn-textSecondary hover:text-fn-text'
              }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between rounded-xl border border-fn-border bg-fn-bgSecondary/60 px-3 py-2">
          <span className="font-medium">Editor Font Size</span>
          <div className="flex items-center gap-1">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => void updatePreferences({ fontSize: sz })}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                  preferences.fontSize === sz
                    ? 'bg-fn-accent text-[#18181B]'
                    : 'text-fn-textSecondary hover:text-fn-text'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Floating Launcher & Panel */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
          Floating Launcher & Panel
        </h3>

        <label className="flex items-center justify-between rounded-xl border border-fn-border bg-fn-bgSecondary/60 px-3 py-2 cursor-pointer">
          <div>
            <p className="font-medium">Show floating icon on webpages</p>
            <p className="text-[11px] text-fn-textSecondary">
              You can still open FloatNote from the Chrome toolbar anytime
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.floatingIconVisible}
            onChange={(e) => void updatePreferences({ floatingIconVisible: e.target.checked })}
            className="h-4 w-4 accent-[#EAB308]"
          />
        </label>

        <div className="flex items-center justify-between rounded-xl border border-fn-border bg-fn-bgSecondary/60 px-3 py-2">
          <div>
            <p className="font-medium">Launcher & Panel Position</p>
            <p className="text-[11px] text-fn-textSecondary">
              Default size: {preferences.defaultPanelSize.width} ×{' '}
              {preferences.defaultPanelSize.height}px
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void updatePreferences({
                floatingIconPosition: { ...DEFAULT_PREFERENCES.floatingIconPosition },
                defaultPanelSize: { ...DEFAULT_PREFERENCES.defaultPanelSize },
                panelPosition: null,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-fn-border bg-fn-bg px-2.5 py-1 text-[11px] font-medium hover:border-fn-accent"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Position
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2.5">
          <div>
            <label className="block text-[10px] font-medium text-fn-textSecondary mb-1">
              Default Width (px)
            </label>
            <input
              type="number"
              min={320}
              max={900}
              value={preferences.defaultPanelSize.width}
              onChange={(e) =>
                void updatePreferences({
                  defaultPanelSize: {
                    ...preferences.defaultPanelSize,
                    width: Math.max(320, Math.min(900, Number(e.target.value) || 400)),
                  },
                })
              }
              className="w-full rounded-lg border border-fn-border bg-fn-bg px-2 py-1 text-xs outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-fn-textSecondary mb-1">
              Default Height (px)
            </label>
            <input
              type="number"
              min={380}
              max={900}
              value={preferences.defaultPanelSize.height}
              onChange={(e) =>
                void updatePreferences({
                  defaultPanelSize: {
                    ...preferences.defaultPanelSize,
                    height: Math.max(380, Math.min(900, Number(e.target.value) || 580)),
                  },
                })
              }
              className="w-full rounded-lg border border-fn-border bg-fn-bg px-2 py-1 text-xs outline-none"
            />
          </div>
        </div>
      </section>

      {/* Capture & Organization Defaults */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
          Capture & Sorting
        </h3>

        <label className="flex items-center justify-between rounded-xl border border-fn-border bg-fn-bgSecondary/60 px-3 py-2 cursor-pointer">
          <div>
            <p className="font-medium">Attach source URL & page title automatically</p>
            <p className="text-[11px] text-fn-textSecondary">
              Applies only when you explicitly capture text, links, images, or screenshots
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.autoSourceMetadata}
            onChange={(e) => void updatePreferences({ autoSourceMetadata: e.target.checked })}
            className="h-4 w-4 accent-[#EAB308]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2.5">
            <label className="block text-[10px] font-medium text-fn-textSecondary mb-1">
              Default Capture Target
            </label>
            <select
              value={preferences.defaultCaptureBehavior}
              onChange={(e) =>
                void updatePreferences({
                  defaultCaptureBehavior: e.target.value as 'recall' | 'note' | 'ask',
                })
              }
              className="w-full rounded-lg border border-fn-border bg-fn-bg px-2 py-1 text-xs outline-none"
            >
              <option value="recall">Recall Library</option>
              <option value="note">New Note</option>
              <option value="ask">Ask Every Time</option>
            </select>
          </div>
          <div className="rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2.5">
            <label className="block text-[10px] font-medium text-fn-textSecondary mb-1">
              Default Sort Order
            </label>
            <select
              value={preferences.defaultSort}
              onChange={(e) =>
                void updatePreferences({
                  defaultSort: e.target.value as 'updatedAt' | 'createdAt' | 'title',
                })
              }
              className="w-full rounded-lg border border-fn-border bg-fn-bg px-2 py-1 text-xs outline-none"
            >
              <option value="updatedAt">Modified Date</option>
              <option value="createdAt">Created Date</option>
              <option value="title">Title</option>
            </select>
          </div>
        </div>
      </section>

      {/* Website Exclusions & Permissions */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
          Website Exclusions & Access
        </h3>

        <form onSubmit={addExcludedDomain} className="flex items-center gap-1.5">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder="Hide launcher on domain (e.g. bank.com)…"
            className="flex-1 rounded-lg border border-fn-border bg-fn-bgSecondary px-2.5 py-1.5 text-xs outline-none focus:border-fn-accent"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1.5 text-xs font-semibold text-[#18181B]"
          >
            <Plus className="h-3.5 w-3.5" />
            Exclude
          </button>
        </form>

        {preferences.excludedDomains.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {preferences.excludedDomains.map((domain) => (
              <span
                key={domain}
                className="inline-flex items-center gap-1 rounded-full border border-fn-border bg-fn-bgSecondary px-2.5 py-0.5 text-[11px]"
              >
                <span>{domain}</span>
                <button
                  type="button"
                  onClick={() =>
                    void updatePreferences({
                      excludedDomains: preferences.excludedDomains.filter((d) => d !== domain),
                    })
                  }
                  aria-label={`Remove ${domain}`}
                  className="text-fn-textSecondary hover:text-fn-danger"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between rounded-xl border border-fn-border bg-fn-bgSecondary/60 px-3 py-2">
          <div>
            <p className="font-medium">In-Panel Screenshot Access (Optional)</p>
            <p className="text-[11px] text-fn-textSecondary">
              {hasOptionalHostPerm === null
                ? 'Configure via Extension Options or use toolbar popup screenshot.'
                : hasOptionalHostPerm
                  ? 'Granted for in-panel visible tab capture.'
                  : 'Not granted — toolbar popup screenshots still work via activeTab.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleOptionalHostPermission()}
            className="shrink-0 rounded-lg border border-fn-border bg-fn-bg px-2.5 py-1 text-[11px] font-medium hover:border-fn-accent"
          >
            {hasOptionalHostPerm ? 'Revoke' : 'Grant'}
          </button>
        </div>
      </section>

      {/* Keyboard Shortcuts */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
            <Keyboard className="h-3.5 w-3.5" />
            Keyboard Shortcuts
          </h3>
          <span className="text-[10px] text-fn-textSecondary">
            Customize at <span className="font-mono">chrome://extensions/shortcuts</span>
          </span>
        </div>
        <div className="divide-y divide-fn-border rounded-xl border border-fn-border bg-fn-bgSecondary/50">
          {KEYBOARD_SHORTCUTS.map((sc) => (
            <div key={sc.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <div>
                <p className="font-medium">{sc.label}</p>
                <p className="text-[10px] text-fn-textSecondary">{sc.scope}</p>
              </div>
              <kbd className="shrink-0 rounded border border-fn-border bg-fn-bg px-1.5 py-0.5 font-mono text-[10px]">
                {sc.defaultKeys}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      {/* Import, Export & Storage Usage */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fn-textSecondary">
          Backup, Export & Storage
        </h3>

        {stats && (
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2.5 text-center">
            <div>
              <p className="text-sm font-bold">{stats.notesCount}</p>
              <p className="text-[10px] text-fn-textSecondary">Notes</p>
            </div>
            <div>
              <p className="text-sm font-bold">{stats.recallCount}</p>
              <p className="text-[10px] text-fn-textSecondary">Recall Items</p>
            </div>
            <div>
              <p className="text-sm font-bold">{formatBytes(stats.attachmentsBytes)}</p>
              <p className="text-[10px] text-fn-textSecondary">
                {stats.attachmentsCount} Attachment(s)
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-fn-accent px-3 py-1.5 font-semibold text-[#18181B] hover:bg-fn-accentHover"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </button>
          <button
            type="button"
            onClick={handleExportAllMarkdown}
            className="inline-flex items-center gap-1 rounded-lg border border-fn-border bg-fn-bg px-2.5 py-1.5 font-medium hover:bg-fn-bgSecondary"
          >
            Export All (.md)
          </button>
          <button
            type="button"
            onClick={handleExportAllText}
            className="inline-flex items-center gap-1 rounded-lg border border-fn-border bg-fn-bg px-2.5 py-1.5 font-medium hover:bg-fn-bgSecondary"
          >
            Export All (.txt)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-2.5">
          <select
            value={importMode}
            onChange={(e) => setImportMode(e.target.value as 'skip' | 'duplicate' | 'overwrite')}
            aria-label="Duplicate resolution mode for backup import"
            className="rounded-lg border border-fn-border bg-fn-bg px-2 py-1 text-xs outline-none"
          >
            <option value="skip">Duplicates: Skip existing</option>
            <option value="duplicate">Duplicates: Import as copies</option>
            <option value="overwrite">Duplicates: Overwrite existing</option>
          </select>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-fn-border bg-fn-bg px-3 py-1 font-medium hover:border-fn-accent"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Backup (.json)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportFile(file);
              e.target.value = '';
            }}
          />
          {importFeedback && (
            <p className="w-full text-[11px] text-fn-textSecondary">{importFeedback}</p>
          )}
        </div>
      </section>

      {/* Privacy & Security */}
      <section className="rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-3 space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck className="h-4 w-4 text-fn-accent" />
          <span>Privacy-First Local Storage</span>
        </div>
        <p className="text-[11px] leading-relaxed text-fn-textSecondary">
          FloatNote operates 100% locally with zero accounts, zero analytics, and zero external data
          transmission. No webpage text or browsing history is ever collected automatically.
        </p>
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-fn-textSecondary">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Local browser storage (IndexedDB) is not encrypted at rest, and uninstalling the
            extension deletes local data. Use the dedicated extension Workspace for sensitive notes
            since Shadow DOM provides style isolation rather than a security sandbox against a
            hostile page.
          </span>
        </p>
        {onReplayOnboarding && (
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="text-[11px] font-medium text-fn-accent hover:underline"
          >
            View First-Time Walkthrough
          </button>
        )}
      </section>

      {/* Danger Zone */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/5 p-3">
        <button
          type="button"
          onClick={() => setConfirmResetPrefs(true)}
          className="rounded-lg border border-fn-border bg-fn-bg px-3 py-1.5 text-xs font-medium hover:bg-fn-bgSecondary"
        >
          Reset Preferences
        </button>
        <button
          type="button"
          onClick={() => setConfirmDeleteAll(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete All Stored Data
        </button>
      </section>

      <ConfirmDialog
        open={confirmResetPrefs}
        title="Reset All Preferences?"
        description="Theme, launcher position, panel size, and excluded domains will return to factory defaults. Your notes and Recall items will NOT be affected."
        confirmLabel="Reset Preferences"
        destructive={false}
        onConfirm={() => {
          setConfirmResetPrefs(false);
          void resetPreferences();
        }}
        onCancel={() => setConfirmResetPrefs(false)}
      />

      <ConfirmDialog
        open={confirmDeleteAll}
        title="Permanently Delete All FloatNote Data?"
        description="This permanently erases ALL notes, Recall captures, folders, and attachments stored in your browser. Export a JSON backup first if you want to keep your data."
        confirmLabel="Erase Everything"
        requireTypedText="DELETE"
        onConfirm={() => {
          setConfirmDeleteAll(false);
          void deleteAllData();
        }}
        onCancel={() => setConfirmDeleteAll(false)}
      />
    </div>
  );
};
