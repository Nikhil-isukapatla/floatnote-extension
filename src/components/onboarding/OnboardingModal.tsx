import React, { useState } from 'react';
import { ArrowRight, Bookmark, Keyboard, ShieldCheck, Sparkles, X } from 'lucide-react';
import { FloatNoteLogo } from '../brand/FloatNoteLogo';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
}

const STEPS = [
  {
    icon: <Sparkles className="h-5 w-5 text-fn-accent" />,
    title: 'Welcome to FloatNote',
    body: 'Take crisp Apple Notes-style notes directly inside any webpage, and build your Recall library for quotes, links, code snippets, images, and screenshots.',
  },
  {
    icon: <Bookmark className="h-5 w-5 text-fn-accent" />,
    title: 'Instant Capture & On This Page',
    body: 'Right-click highlighted text, links, or images to save them with automatic source attribution. Revisit any website later and see what you saved under "On This Page".',
  },
  {
    icon: <ShieldCheck className="h-5 w-5 text-fn-accent" />,
    title: '100% Local-First & Private',
    body: 'Everything lives locally on your device inside extension-origin IndexedDB. Export complete JSON, Markdown, or text backups anytime from Settings.',
  },
] as const;

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onComplete }) => {
  const [step, setStep] = useState(0);
  if (!open) return null;

  const current = STEPS[step] ?? STEPS[0];
  const isLast = step === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="FloatNote Welcome Onboarding"
    >
      <div className="w-full max-w-sm rounded-2xl border border-fn-border bg-fn-bg p-5 text-fn-text shadow-fn-panel">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FloatNoteLogo size={28} />
            <span className="text-sm font-bold tracking-tight">FloatNote</span>
          </div>
          <button
            type="button"
            onClick={onComplete}
            aria-label="Skip onboarding"
            className="rounded-lg p-1 text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-fn-border bg-fn-bgSecondary/60 p-4">
          <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-fn-accent/15">
            {current.icon}
          </div>
          <h3 className="text-sm font-semibold">{current.title}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-fn-textSecondary">{current.body}</p>
        </div>

        {step === 1 && (
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-fn-border bg-fn-bgSecondary/40 px-3 py-2 text-[11px] text-fn-textSecondary">
            <Keyboard className="h-3.5 w-3.5 shrink-0 text-fn-accent" />
            <span>
              Tip: Press <kbd className="font-mono font-semibold text-fn-text">Alt+Shift+N</kbd> to
              toggle FloatNote anywhere.
            </span>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {STEPS.map((s, idx) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step ? 'w-5 bg-fn-accent' : 'w-1.5 bg-fn-border'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-fn-textSecondary hover:text-fn-text"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onComplete();
                } else {
                  setStep((s) => s + 1);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-3.5 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-fn-accentHover"
            >
              <span>{isLast ? 'Get Started' : 'Next'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
