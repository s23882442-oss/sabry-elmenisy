/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        ui: ['Cairo', 'Noto Kufi Arabic', 'Tahoma', 'sans-serif'],
        quran: ['Amiri', 'Traditional Arabic', 'serif'],
      },
    },
  },
  plugins: [],
};
