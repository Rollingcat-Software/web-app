import { describe, it, expect } from 'vitest'
import { CreateUserSchema, UpdateUserSchema } from '../userValidator'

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
]

const baseCreate = {
    email: 'new@example.com',
    firstName: 'New',
    lastName: 'User',
    password: 'Str0ng!Password',
}

describe('userValidator seeded identifiers', () => {
    it('CreateUserSchema accepts every seeded tenant and role identifier', () => {
        for (const tenantId of SEEDED_TENANT_IDS) {
            for (const roleId of SEEDED_ROLE_IDS) {
                const result = CreateUserSchema.safeParse({ ...baseCreate, tenantId, roleIds: [roleId] })
                expect(result.success, `${tenantId} / ${roleId}`).toBe(true)
            }
        }
    })

    it('UpdateUserSchema accepts every seeded role identifier', () => {
        for (const roleId of SEEDED_ROLE_IDS) {
            const result = UpdateUserSchema.safeParse({ roleIds: [roleId] })
            expect(result.success, roleId).toBe(true)
        }
    })

    it('CreateUserSchema refuses malformed role identifiers', () => {
        for (const bad of MALFORMED_IDS) {
            const result = CreateUserSchema.safeParse({
                ...baseCreate,
                tenantId: SEEDED_TENANT_IDS[0],
                roleIds: [bad],
            })
            expect(result.success, JSON.stringify(bad)).toBe(false)
        }
    })

    it('UpdateUserSchema refuses malformed role identifiers', () => {
        for (const bad of MALFORMED_IDS) {
            const result = UpdateUserSchema.safeParse({ roleIds: [bad] })
            expect(result.success, JSON.stringify(bad)).toBe(false)
        }
    })
})
