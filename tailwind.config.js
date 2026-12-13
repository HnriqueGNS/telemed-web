/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Tokens do padrão "Equilibrada" (opção 3 do workshop de telas)
      colors: { marca: { 50: '#ecf6f7', 100: '#cfe9ec', 700: '#0f5c6e', 800: '#0c4a59', 900: '#0f3d4c' } },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
}
