/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        campBg: '#FFFBEB',
        rinBlue: '#3B82F6',
        nadeshikoPink: '#F472B6',
        forest: '#10B981',
        sunset: '#F59E0B',
        dark: '#374151',
      },
      fontFamily: {
        sans: ['"Zen Maru Gothic"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
