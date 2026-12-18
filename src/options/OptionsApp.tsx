import React, { useEffect } from 'react';
import { SquareArrowOutUpRight } from 'lucide-react';
import { FloatNoteLogo } from '../components/brand/FloatNoteLogo';
import { OnboardingModal } from '../components/onboarding/OnboardingModal';
import { SettingsView } from '../components/settings/SettingsView';
import { APP_TAGLINE } from '../shared/constants/defaults';
import { storageClient } from '../shared/storage/client';
import { resolveEffectiveDarkMode } from '../shared/storage/preferences';
import { useFloatNoteStore } from '../store/useFloatNoteStore';

export const OptionsApp: React.FC = () => {
  const initialized = useFloatNoteStore((s) => s.initialized);
  const preferences = useFloatNoteStore((s) => s.preferences);
  const hydrate = useFloatNoteStore((s) => s.hydrate);
  const updatePreferences = useFloatNoteStore((s) => s.updatePreferences);
  const [replayOnboarding, setReplayOnboarding] = React.useState(false);

  useEffect(() => {
    if (!initialized) {
      void hydrate();
    }
  }, [initialized, hydrate]);

  const isDark = resolveEffectiveDarkMode(preferences.theme);

  return (
    <div
      className={`fn-theme-root ${isDark ? 'dark' : ''} min-h-screen bg-fn-bgSecondary py-6 px-4`}
    >
      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-fn-border bg-fn-bg shadow-fn-panel">
        <header className="flex items-center justify-between border-b border-fn-border px-5 py-4">
          <div className="flex items-center gap-3">
            <FloatNoteLogo size={32} />
            <div>
              <h1 className="text-base font-bold">FloatNote Settings & Privacy</h1>
              <p className="text-xs text-fn-textSecondary">{APP_TAGLINE}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void storageClient.openWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-fn-accent px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-fn-accentHover"
          >
            <SquareArrowOutUpRight className="h-3.5 w-3.5" />
            Open Workspace
          </button>
        </header>

        <SettingsView onReplayOnboarding={() => setReplayOnboarding(true)} />
      </div>

      <OnboardingModal
        open={replayOnboarding}
        onComplete={() => {
          setReplayOnboarding(false);
          if (!preferences.onboardingCompleted) {
            void updatePreferences({ onboardingCompleted: true });
          }
        }}
      />
    </div>
  );
};
