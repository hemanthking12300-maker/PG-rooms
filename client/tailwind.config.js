/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 10px 30px -10px rgba(15, 41, 74, 0.12), 0 4px 10px -4px rgba(15, 41, 74, 0.06)',
        elevated: '0 22px 48px -14px rgba(15, 41, 74, 0.2)',
        '3d-sm': '0 4px 0 0 #dbeafe, 0 10px 24px -6px rgba(15, 41, 74, 0.12)',
        '3d-md': '0 7px 0 0 #dbeafe, 0 22px 42px -10px rgba(15, 41, 74, 0.18)',
        '3d-dark': '0 8px 0 0 #09182c, 0 24px 50px -12px rgba(7, 19, 36, 0.72)',
      },
    },
  },
  plugins: [],
};
