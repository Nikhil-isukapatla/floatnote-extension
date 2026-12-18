import React, { useEffect } from 'react';
import { DashboardShell } from '../components/layout/DashboardShell';
import { resolveEffectiveDarkMode } from '../shared/storage/preferences';
import { useFloatNoteStore } from '../store/useFloatNoteStore';

export const WorkspaceApp: React.FC = () => {
  const items = useFloatNoteStore((s) => s.items);
  const initialized = useFloatNoteStore((s) => s.initialized);
  const preferences = useFloatNoteStore((s) => s.preferences);
  const setActiveTab = useFloatNoteStore((s) => s.setActiveTab);
  const setSelectedItemId = useFloatNoteStore((s) => s.setSelectedItemId);

  useEffect(() => {
    if (!initialized) return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('item');
    if (targetId) {
      const target = items.find((i) => i.id === targetId);
      if (target) {
        setActiveTab(target.kind === 'note' ? 'notes' : 'recall');
        setSelectedItemId(target.id);
      }
    }
  }, [initialized, items, setActiveTab, setSelectedItemId]);

  const isDark = resolveEffectiveDarkMode(preferences.theme);

  return (
    <div className={`fn-theme-root ${isDark ? 'dark' : ''} h-screen w-screen bg-fn-bg`}>
      <div className="mx-auto flex h-full max-w-6xl flex-col border-x border-fn-border shadow-sm">
        <DashboardShell mode="workspace" />
      </div>
    </div>
  );
};
