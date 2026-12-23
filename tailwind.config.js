/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#EFF5F9',
          100: '#DCE8F0',
          200: '#B9D0DF',
          300: '#8BB0C8',
          400: '#5688A8',
          500: '#346B8E',
          600: '#1F4F70',
          700: '#183F5B',
          800: '#14304A',
          900: '#0E2236',
        },
      },
    },
  },
  plugins: [],
}
