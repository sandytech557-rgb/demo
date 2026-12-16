/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        hs: {
          bg: '#090D18',
          secondary: '#111827',
          card: '#171E30',
          elevated: '#202A40',
          purple: '#7049F5',
          blue: '#398BFF',
          green: '#22C55E',
          text: '#F8FAFC',
          muted: '#94A3B8',
          border: '#293047',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
