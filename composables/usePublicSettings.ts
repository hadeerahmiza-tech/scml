/** Centre name etc. — safe to call pre-login (kiosk, login page) and everywhere else. */
export function usePublicSettings() {
  return useFetch('/api/public/settings', { key: 'public-settings', default: () => ({ centre_name: 'Si Comel' }) })
}
