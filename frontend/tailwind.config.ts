import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          950: '#081F17',
          900: '#0B281E',
          800: '#12382B',
          700: '#194A39',
        },
        cream: {
          50: '#FBF7EE',
          100: '#F4EDE0',
          200: '#E8DEC8',
        },
        gold: {
          300: '#F4D58D',
          400: '#E2B857',
          500: '#D4A853',
          600: '#B5842E',
        },
        crimson: {
          500: '#B83A3A',
          600: '#9E2A2B',
          700: '#7C1F20',
        },
      },
      fontFamily: {
        serif: ['Georgia', 'Cambria', '"Times New Roman"', 'Times', 'serif'],
      },
    },
  },
  plugins: [],
};

export default config;
