/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Sora', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          DEFAULT: '#17122e',
          900: '#100c22',
          800: '#17122e',
          700: '#241c42',
          600: '#3b3060',
          500: '#5a4d82',
        },
        iris: {
          50: '#f4f1ff',
          100: '#ebe5ff',
          200: '#d9cfff',
          300: '#bfaeff',
          400: '#a287ff',
          500: '#8464ff',
          600: '#6d4aff',
          700: '#5a35e6',
          800: '#4a2bbb',
          900: '#3e2694',
        },
        mint: { 400: '#5ee0b0', 500: '#2ecb95', 600: '#16a97a' },
        coral: { 400: '#ff8a76', 500: '#f8674d', 600: '#dc4a30' },
        sand: { 50: '#faf8f3', 100: '#f4f0e6', 200: '#e8e1d1' },
        canvas: { DEFAULT: '#f7f5fc', dark: '#0d0a1a' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(23,18,46,.04), 0 10px 30px -18px rgba(23,18,46,.22)',
        lift: '0 24px 60px -28px rgba(35,20,90,.38)',
        glow: '0 0 0 1px rgba(109,74,255,.16), 0 18px 40px -20px rgba(109,74,255,.65)',
      },
      borderRadius: {
        xl: '0.9rem',
        '2xl': '1.15rem',
        '3xl': '1.6rem',
      },
      keyframes: {
        'fade-up': { from: { opacity: 0, transform: 'translateY(14px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'scale-in': { from: { opacity: 0, transform: 'scale(.97)' }, to: { opacity: 1, transform: 'scale(1)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        drift: { '0%,100%': { transform: 'translate3d(0,0,0)' }, '50%': { transform: 'translate3d(0,-12px,0)' } },
      },
      animation: {
        'fade-up': 'fade-up .5s cubic-bezier(.22,1,.36,1) both',
        'fade-in': 'fade-in .3s ease both',
        'scale-in': 'scale-in .18s ease-out both',
        shimmer: 'shimmer 1.8s infinite',
        drift: 'drift 7s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
