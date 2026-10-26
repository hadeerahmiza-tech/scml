export default {
  content: ['./components/**/*.{vue,js,ts}', './layouts/**/*.vue', './pages/**/*.vue', './app.vue'],
  theme: {
    extend: {
      colors: {
        sc: {
          // The primary, honey and ink families follow the signed-in person's branch
          // colour — see utils/brand.ts. Defaults live in main.css.
          orange: 'rgb(var(--sc-orange) / <alpha-value>)',
          'orange-600': 'rgb(var(--sc-orange-600) / <alpha-value>)',
          'orange-700': 'rgb(var(--sc-orange-700) / <alpha-value>)',
          'orange-50': 'rgb(var(--sc-orange-50) / <alpha-value>)',
          honey: 'rgb(var(--sc-honey) / <alpha-value>)',
          'honey-100': 'rgb(var(--sc-honey-100) / <alpha-value>)',
          'honey-50': 'rgb(var(--sc-honey-50) / <alpha-value>)',
          wing: '#CFE3E6', ink: 'rgb(var(--sc-ink) / <alpha-value>)',
          n900: '#1B1F24', n700: '#3C444D', n500: '#6B7480',
          n300: '#CBD2DA', n200: '#E3E8ED', n100: '#F1F4F7', n50: '#F7F9FB',
          success: '#2F9E6B', 'success-700': '#1F7A52',
          warning: 'rgb(var(--sc-honey) / <alpha-value>)',
          'warning-700': 'rgb(var(--sc-warning-700) / <alpha-value>)',
          danger: '#D9412B', 'danger-700': '#B8321F',
          info: '#3A8FA3', 'info-700': '#2A6E7E',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        brand: ['"Baloo 2"', 'system-ui', 'sans-serif'],
      },
    },
  },
}
