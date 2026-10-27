import { SERVER_MS, SERVER_VALUES_MS } from '~/i18n/server'

/**
 * Put a message the server wrote (an error, a notification) into the viewer's language.
 *
 * Messages arrive in English with names and numbers already filled in, so each Malay
 * line is matched as a pattern: "Payment received — {}" matches any invoice number and
 * carries it across. The most specific pattern wins, so "Early pick-up — {} at {}" beats
 * "Early pick-up — {}". A message with no pattern is shown as it came.
 */
type Rule = { re: RegExp; ms: string; weight: number; joined: boolean }
let rules: Rule[] | null = null

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function compile(): Rule[] {
  return SERVER_MS
    .map(([en, ms]) => ({
      re: new RegExp('^' + en.split('{}').map(escape).join('(.+?)') + '$', 's'),
      ms,
      weight: en.replace(/\{\}/g, '').length,
      joined: en.includes(' · '),
    }))
    .sort((a, b) => b.weight - a.weight)
}

const value = (v: string) => SERVER_VALUES_MS[v] ?? v

function one(text: string, joinedOnly = false): string | null {
  rules ??= compile()
  for (const r of rules) {
    if (joinedOnly && !r.joined) continue
    const m = r.re.exec(text)
    if (m) return r.ms.replace(/\{(\d+)\}/g, (_, i) => value(m[Number(i)] ?? ''))
  }
  return null
}

export function serverText(text: string | null | undefined, locale: string) {
  if (!text || locale !== 'ms') return text ?? ''
  // Some notifications are pieces joined with " · " (who, how many photos, close-ups).
  // Only a pattern that is itself joined may take such a message whole; otherwise a
  // pattern like "{} close-up(s) of {}" would swallow the other pieces into its first {}.
  const joined = text.includes(' · ')
  const whole = one(text, joined)
  if (whole != null) return whole
  if (joined) return text.split(' · ').map((p) => one(p) ?? value(p)).join(' · ')
  return text
}
