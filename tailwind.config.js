export default {
  content: ['./components/**/*.{vue,js,ts}', './layouts/**/*.vue', './pages/**/*.vue', './app.vue'],
  theme: {
    extend: {
      colors: {
        sc: {
          orange: '#EF7027', 'orange-600': '#D65A14', 'orange-700': '#B84A0F', 'orange-50': '#FEF2EA',
          honey: '#F8B934', 'honey-100': '#FFF4DA', 'honey-50': '#FFFAF2',
          wing: '#CFE3E6', ink: '#2E1A0E',
          n900: '#1B1F24', n700: '#3C444D', n500: '#6B7480',
          n300: '#CBD2DA', n200: '#E3E8ED', n100: '#F1F4F7', n50: '#F7F9FB',
          success: '#2F9E6B', 'success-700': '#1F7A52',
          warning: '#F8B934', 'warning-700': '#8A5A00',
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
