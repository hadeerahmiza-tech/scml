import { isAdmin } from './auth'

/**
 * Teachers care for children; they do not contact families. Contact details are an
 * admin's business, so they never leave the server for a teacher.
 * Redacting here rather than hiding in the template means it is not in the payload
 * at all — a teacher cannot read it out of the network tab.
 */
export const canSeeContact = (actor: { role: string }) => isAdmin(actor)

export const HIDDEN = null

export function guardianFor(actor: { role: string }, g: any) {
  const base = {
    id: g.id, user_id: g.user_id, name: g.name, relationship: g.relationship,
    is_primary: g.is_primary, is_billing: g.is_billing,
    is_emergency: g.is_emergency, can_pickup: g.can_pickup,
  }
  if (!canSeeContact(actor)) return base
  return { ...base, phone: g.phone, email: g.email }
}

export function pickupFor(actor: { role: string }, p: any) {
  const base = {
    id: p.id, name: p.name, relationship: p.relationship,
    priority: p.priority, is_active: p.is_active, note: p.note,
    has_card: !!p.nfc_uid,
  }
  if (!canSeeContact(actor)) return base
  return { ...base, phone: p.phone, nfc_uid: p.nfc_uid }
}
