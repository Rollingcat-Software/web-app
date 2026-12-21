import { describe, it, expect } from 'vitest'
import { idSchema, idSchemaWith } from '../idValidator'

// Seeded identifiers the product ships use, including ones without RFC 4122
// version/variant bits.
const SEEDED_TENANT_IDS = [
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000001',
]

const SEEDED_ROLE_IDS = [
    '30000000-0000-0000-0001-000000000001',
    '10000000-0000-0000-0001-000000000001',
    '20000000-0000-0000-0001-000000000001',
]

const MALFORMED_IDS = [
    '',
    'not-a-guid',
    '11111111111111111111111111111111',
    '11111111-1111-1111-1111-11111111111g',
    '11111111-1111-1111-1111-1111111111111',
    '11111111-1111-1111-1111',
]

describe('idSchema', () => {
    it('accepts seeded tenant identifiers without RFC version/variant bits', () => {
        for (const id of SEEDED_TENANT_IDS) {
            expect(idSchema.safeParse(id).success, id).toBe(true)
        }
    })

    it('accepts seeded role identifiers without RFC version/variant bits', () => {
        for (const id of SEEDED_ROLE_IDS) {
            expect(idSchema.safeParse(id).success, id).toBe(true)
        }
    })

    it('accepts a version 4 identifier', () => {
        expect(idSchema.safeParse('11111111-1111-4111-8111-111111111111').success).toBe(true)
    })

    it('refuses malformed identifiers', () => {
        for (const bad of MALFORMED_IDS) {
            expect(idSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false)
        }
    })
})

describe('idSchemaWith', () => {
    it('applies the same rule with a custom message for empty and malformed ids', () => {
        const schema = idSchemaWith('Please select a tenant')
        for (const bad of MALFORMED_IDS) {
            const result = schema.safeParse(bad)
            expect(result.success, JSON.stringify(bad)).toBe(false)
            if (!result.success) {
                expect(result.error.issues[0].message).toBe('Please select a tenant')
            }
        }
    })

    it('accepts seeded identifiers', () => {
        const schema = idSchemaWith('Please select a tenant')
        for (const id of [...SEEDED_TENANT_IDS, ...SEEDED_ROLE_IDS]) {
            expect(schema.safeParse(id).success, id).toBe(true)
        }
    })
})
