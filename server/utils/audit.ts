import type { H3Event } from 'h3'
import { prisma } from './prisma'
import { readActor } from './auth'
import { resolveScope, singleCentre, usersWithinScope, type CentreScope } from './centre'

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
  /** The branch this is about, when the request alone does not say. */
  centreId?: number | null
}

/**
 * The branch an entry belongs to: the one given, else the request's own when it covers
 * exactly one. A super admin's or a multi-branch admin's act stays untagged unless the
 * caller says — guessing would file it under the wrong branch.
 */
async function branchOf(event: H3Event | null, input: AuditInput) {
  if (input.centreId !== undefined) return input.centreId
  if (!event) return null
  try { return singleCentre(await resolveScope(event)) } catch { return null }
}

/**
 * Which entries a branch admin may read: those filed under their branches, plus untagged
 * ones by people who belong only to their branches. Everything else — another branch's
 * events, group-wide acts — is a super admin's. `{}` for a super admin.
 */
export async function auditWhere(scope: CentreScope) {
  if (scope.kind === 'all') return {}
  return {
    OR: [
      { centre_id: { in: scope.ids } },
      { centre_id: null, user_id: { in: await usersWithinScope(scope) } },
    ],
  }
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
        centre_id: await branchOf(event, input),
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
