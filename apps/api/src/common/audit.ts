import type { Tx } from '../modules/catalog/store.js'

const flags = new Set(['enabled', 'deleted', 'hidden', 'assigned', 'configured', 'hasNote', 'value'])
const enums = new Set(['USER','ADMIN','ACTIVE','LOCKED','DEACTIVATED','DRAFT','PUBLISHED','PENDING',
  'PROCESSING','READY','FAILED','CANCELLED','SCHEDULED','SENDING','SENT','RESOLVED','REJECTED',
  'ALL','SELECTED','SPAM','ABUSE','MANIPULATION','NO_RECIPIENTS','DELIVERY_ERROR'])

function snapshot(input: unknown) {
  const out: Record<string, string | boolean | number> = {}
  if (input && typeof input === 'object') for (const [key, value] of Object.entries(input)) {
    if (['deletedAt', 'hiddenAt'].includes(key)) out[key.slice(0, -2)] = Boolean(value)
    if (flags.has(key) && typeof value === 'boolean') out[key] = value
    if (['state','role','publishState','audience','reason'].includes(key) &&
      typeof value === 'string' && enums.has(value)) out[key] = value
    if (['score','attempts','revoked','delivered','maxUploadMiB'].includes(key) &&
      typeof value === 'number' && Number.isSafeInteger(value)) out[key] = value
  }
  return out
}

export function audit(tx: Tx, actorId: string | null, action: string, targetType: string, targetId: string,
  before: unknown, after: unknown, result: 'SUCCESS' | 'FAILED' = 'SUCCESS') {
  return tx.auditLog.create({ data: { actorId, action, targetType, targetId,
    metadata: { result, before: snapshot(before), after: snapshot(after) } } })
}

export function safeAudit<T extends { metadata: unknown }>(row: T) {
  const { metadata, ...fields } = row
  const data = metadata as Record<string, unknown> | null
  return { ...fields, result: data?.result === 'FAILED' ? 'FAILED' : 'SUCCESS',
    before: snapshot(data?.before), after: snapshot(data?.after) }
}
