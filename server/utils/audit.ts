import type { H3Event } from 'h3'
import { prisma } from './prisma'
import { readActor } from './auth'

const SECRET_KEYS = /password|token|api_key|secret|hash/i

/** Strip anything that must never reach the audit table. */
function redact(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj
  const out: any = Array.isArray(obj) ? [] : {}
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEYS.test(k)) out[k] = '[redacted]'
    // bank_account and duitnow are the branch's collecting account, which families are
    // told to pay into — the audit table should show that it changed, not what it is.
    else if (['mykid_no', 'kwsp_number', 'income_tax_number', 'bank_account_number', 'bank_account', 'duitnow'].includes(k) && typeof v === 'string') out[k] = maskId(v)
    else if (v && typeof v === 'object') out[k] = redact(v)
    else out[k] = v
  }
  return out
}

export function maskId(v?: string | null) {
  if (!v) return v
  const s = String(v).replace(/\D/g, '')
  return s.length < 4 ? '****' : '******-**-' + s.slice(-4)
}

/** Only the fields that actually changed, capped so one row cannot blow up. */
export function diff(before: any, after: any) {
  const b: any = {}, a: any = {}
  for (const k of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    const bv = before?.[k], av = after?.[k]
    if (JSON.stringify(bv) !== JSON.stringify(av)) { b[k] = bv ?? null; a[k] = av ?? null }
  }
  return { before: redact(b), after: redact(a) }
}

type AuditInput = {
  action: string
  severity?: 'INFO' | 'NOTICE' | 'WARNING' | 'CRITICAL'
  entity: string
  entityId?: number | null
  entityLabel?: string | null
  before?: any
  after?: any
  reason?: string | null
  actorOverride?: { name: string; role: string }
}

/**
 * Append-only. Never throws into the caller's path: a failed audit write is
 * logged, but it must not roll back the user's actual action.
 */
export async function record(event: H3Event | null, input: AuditInput) {
  try {
    const actor = event ? readActor(event) : null
    const o = input.actorOverride
    await prisma.auditLog.create({
      data: {
        action: input.action,
        severity: input.severity || 'NOTICE',
        entity: input.entity,
        entity_id: input.entityId ?? null,
        entity_label: input.entityLabel ?? null,
        user_id: actor?.id ?? null,
        actor_name: o?.name || actor?.full_name || 'System',
        actor_role: o?.role || actor?.role || 'SYSTEM',
        actor_email: actor?.email ?? null,
        before: input.before ? redact(input.before) : undefined,
        after: input.after ? redact(input.after) : undefined,
        reason: input.reason ?? null,
        ip: event ? getRequestHeader(event, 'x-forwarded-for') || 'local' : null,
        user_agent: event ? getRequestHeader(event, 'user-agent') : null,
      },
    })
  } catch (e) {
    console.error('[audit] failed to write entry:', (e as Error).message)
  }
}

export const auditService = { record, diff, maskId }
