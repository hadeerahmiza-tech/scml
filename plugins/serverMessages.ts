/**
 * Every error the server sends back is in English; this puts its message into the
 * viewer's language before any screen reads it, so the ~60 places that show
 * `e.data.message` need no change of their own.
 */
export default defineNuxtPlugin(() => {
  const { locale } = useLang()
  globalThis.$fetch = $fetch.create({
    onResponseError({ response }) {
      const data: any = response._data
      if (data && typeof data.message === 'string') data.message = serverText(data.message, locale.value)
    },
  }) as typeof $fetch
})
