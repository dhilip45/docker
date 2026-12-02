import colors from 'tailwindcss/colors';

// Design tokens follow the HREase reference UI: Inter, #3b7cf4 primary, Tailwind's gray scale.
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
        slate: colors.gray, // existing slate-* classes now resolve to the reference grays
        primary: { DEFAULT: '#3b7cf4', dark: '#2f6be0', soft: '#eaf1fe', line: '#cfe0fb', ghost: '#f5f8ff', ghostline: '#cfdcf6' },
      },
      boxShadow: {
        card: '0 1px 3px rgba(17,24,39,.05)',
        window: '0 20px 60px rgba(30,41,90,.12), 0 2px 8px rgba(0,0,0,.06)',
      },
    },
  },
};
