import { z } from 'zod'

/**
 * A UUID-shaped identifier: 8-4-4-4-12 hex digits.
 *
 * Uses `z.guid()` rather than `z.uuid()` on purpose: zod 4's `.uuid()` also
 * enforces RFC 4122 version and variant bits, but the product seeds identifiers
 * without them (tenants `11111111-1111-1111-1111-111111111111` and
 * `00000000-0000-0000-0000-000000000001`, roles `30000000-...`,
 * `10000000-...`, `20000000-...`). The backend accepts any 8-4-4-4-12 hex id.
 *
 * `message` overrides the default validation message for form fields that
 * need their own wording; the rule itself stays defined once here.
 */
export function idSchemaWith(message?: string) {
    return message === undefined ? z.guid() : z.guid({ message })
}

export const idSchema = idSchemaWith()
