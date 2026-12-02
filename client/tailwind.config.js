import colors from 'tailwindcss/colors';

// Design tokens follow the reference UI: HSL channels live in src/index.css as CSS variables,
// so light and dark themes swap at runtime. Existing slate-* classes keep resolving to grays.
const token = (name) => `hsl(var(--${name}) / <alpha-value>)`;
const fixed = (name, a) => `hsl(var(--${name}) / ${a})`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        slate: colors.gray,
        border: token('border'), input: token('input'), ring: token('ring'),
        background: token('background'), foreground: token('foreground'),
        surface: { DEFAULT: token('surface'), raised: token('surface-raised') },
        sidebar: token('sidebar'),
        card: { DEFAULT: token('card'), foreground: token('card-foreground') },
        muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
        accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
        primary: {
          DEFAULT: token('primary'), foreground: token('primary-foreground'),
          dark: 'hsl(213 94% 40%)', soft: fixed('primary', 0.1), line: fixed('primary', 0.25),
          ghost: fixed('primary', 0.06), ghostline: fixed('primary', 0.2),
        },
        healthy: token('healthy'), warning: token('warning'), critical: token('critical'), info: token('info'),
      },
      borderRadius: { xl: 'calc(var(--radius) + 4px)', lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'pop-in': { from: { opacity: 0, transform: 'translateY(6px) scale(.98)' }, to: { opacity: 1, transform: 'none' } },
        'slide-in': { from: { opacity: 0, transform: 'translateX(12px)' }, to: { opacity: 1, transform: 'none' } },
        'drop': { from: { opacity: 0, transform: 'translateY(-4px)' }, to: { opacity: 1, transform: 'none' } },
      },
      animation: { 'fade-in': 'fade-in .15s ease-out', 'pop-in': 'pop-in .18s ease-out', 'slide-in': 'slide-in .2s ease-out', drop: 'drop .15s ease-out' },
      boxShadow: { card: '0 1px 2px 0 hsl(240 10% 10% / 0.04)', window: '0 20px 60px rgba(30,41,90,.12)' },
    },
  },
};
