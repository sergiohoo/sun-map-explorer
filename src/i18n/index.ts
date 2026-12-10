import { createI18n } from 'vue-i18n'
import es from './es'
import en from './en'
import ar from './ar'
import type { Lang } from '../lib/urlState'

export const i18n = createI18n({
  legacy: false,
  locale: 'es',
  fallbackLocale: 'en',
  messages: { es, en, ar },
})

/** Applies locale, document language and text direction (RTL for Arabic). */
export function applyLang(lang: Lang) {
  i18n.global.locale.value = lang
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
}
