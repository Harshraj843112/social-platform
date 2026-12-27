/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
    // Scan the shared UI package so its token classes (bg-primary, etc.) are generated.
    '../../packages/ui/src/**/*.{js,jsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Design tokens wired to CSS variables (see src/index.css) so light/dark
        // themes swap by changing the variables, not the class names.
        primary: 'var(--color-primary)',
        'primary-hover': 'var(--color-primary-hover)',
        secondary: 'var(--color-secondary)',
        background: 'var(--color-background)',
        surface: 'var(--color-surface)',
        surface2: 'var(--color-surface-2)',
        surface3: 'var(--color-surface-3)',
        ink: 'var(--color-ink)',
        muted: 'var(--color-muted)',
        soft: 'var(--color-soft)',
        border: 'var(--color-border)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        error: 'var(--color-error)',
      },
      borderRadius: {
        xl: '0.875rem', // 14px — buttons/controls
        '2xl': '1.25rem', // 20px — cards
        '3xl': '1.75rem', // 28px — large panels / sheets
      },
      boxShadow: {
        card: '0 1px 2px rgba(23,26,38,0.04), 0 4px 16px rgba(23,26,38,0.06)',
        float: '0 8px 30px rgba(23,26,38,0.12)',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Segoe UI', 'system-ui', 'sans-serif'],
        deva: ['"Noto Sans Devanagari"', '"Plus Jakarta Sans"', 'sans-serif'],
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
};
