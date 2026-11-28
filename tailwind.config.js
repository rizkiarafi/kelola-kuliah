/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'monospace'],
      },
      colors: {
        brand: {
          darkest: '#0E3B26',
          primary: '#165B3A',
          hover: '#124B30',
          emerald: '#228B54',
          mint: '#52B788',
          soft: '#E8F5EE',
        },
      },
    },
  },
  plugins: [],
};
