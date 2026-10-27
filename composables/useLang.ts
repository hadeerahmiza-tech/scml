import en from '~/i18n/en'
import ms from '~/i18n/ms'

const MESSAGES: Record<string, any> = { en, ms }
export const LOCALES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ms', label: 'Bahasa Melayu', short: 'BM' },
]

export const useLang = () => {
  // Cookie so the choice survives a reload and is available during SSR.
  const cookie = useCookie<string>('sc_lang', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', path: '/' })
  const locale = useState<string>('sc_locale', () => cookie.value || 'en')

  /**
   * Look a key up by dotted path, with {name} style placeholders.
   *
   * A key found in neither language returns what follows its section: a label looked up
   * from data — `t('rel.' + relationship)` — then shows the value itself ("Grandmother",
   * typed in on an import) rather than a raw key.
   */
  function t(key: string, vars?: Record<string, any>) {
    const walk = (o: any) => key.split('.').reduce((a, k) => (a == null ? a : a[k]), o)
    const missing = key.slice(key.indexOf('.') + 1)
    let s = walk(MESSAGES[locale.value]) ?? walk(MESSAGES.en) ?? missing
    if (typeof s !== 'string') return missing
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
    return s
  }

  async function setLocale(code: string, persist = true) {
    if (!MESSAGES[code]) return
    locale.value = code
    cookie.value = code
    if (persist) await $fetch('/api/auth/language', { method: 'POST', body: { language: code } }).catch(() => {})
  }

  /**
   * The locale dates and times are written in, so month and day names follow the toggle
   * ("27 Okt 2026" in BM). Pass it to toLocaleDateString / toLocaleTimeString in place of
   * a fixed 'en-GB'.
   */
  const dateLocale = computed(() => (locale.value === 'ms' ? 'ms-MY' : 'en-GB'))

  return { locale, t, setLocale, locales: LOCALES, dateLocale }
}
