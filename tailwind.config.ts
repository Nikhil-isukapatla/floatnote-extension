import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './popup.html',
    './workspace.html',
    './options.html',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        fn: {
          bg: 'var(--fn-bg)',
          bgSecondary: 'var(--fn-bg-secondary)',
          text: 'var(--fn-text)',
          textSecondary: 'var(--fn-text-secondary)',
          accent: 'var(--fn-accent)',
          accentHover: 'var(--fn-accent-hover)',
          border: 'var(--fn-border)',
          danger: 'var(--fn-danger)',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        mono: [
          '"SF Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        'fn-launcher': '0 6px 20px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.08)',
        'fn-panel': '0 20px 50px rgba(0, 0, 0, 0.18), 0 4px 16px rgba(0, 0, 0, 0.08)',
        'fn-card': '0 1px 3px rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
};

export default config;
