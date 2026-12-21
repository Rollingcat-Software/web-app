/**
 * Behavioural test — UserFormPage user_type + roleIds wiring (2026-06-01).
 *
 * Locks in the "full separation + wiring" contract:
 *  - the conflated "Role" field is replaced by a "User Type" (platform tier) select;
 *  - the "Assigned Roles" multi-select is PRE-POPULATED on edit from the user's
 *    current role NAMES (mapped to ids via the role catalog);
 *  - on submit, the selected role IDs are forwarded to updateUser as `roleIds`,
 *    and a ROOT caller's `userType` is forwarded too.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import '@/i18n'

const updateUser = vi.fn().mockResolvedValue({})
const createUser = vi.fn().mockResolvedValue({})

// Editing user u1: platform tier TENANT_MEMBER, holds the "Editor" role (by name).
const existingUser = {
    id: 'u1',
    email: 'edit@example.com',
    firstName: 'Ed',
    lastName: 'Itor',
    status: 'ACTIVE',
    tenantId: '11111111-1111-1111-1111-111111111111',
    userType: 'TENANT_MEMBER',
    roles: ['Editor'],
}

vi.mock('@features/users', () => ({
    useUsers: () => ({ createUser, updateUser }),
    useUser: () => ({ user: existingUser, loading: false }),
}))

const SEEDED_TENANT_ID = '11111111-1111-1111-1111-111111111111'

vi.mock('@features/tenants', () => ({
    useTenants: () => ({
        tenants: [
            { id: SEEDED_TENANT_ID, name: 'Acme', slug: 'acme' },
            { id: 'not-a-guid', name: 'Broken Tenant', slug: 'broken' },
        ],
        loading: false,
    }),
}))

vi.mock('@features/roles', () => ({
    useRoles: () => ({
        roles: [
            { id: 'role-editor', name: 'Editor', description: 'Edits', active: true },
            { id: 'role-viewer', name: 'Viewer', description: 'Reads', active: true },
        ],
        loading: false,
    }),
}))

// ROOT caller — may set the platform tier, so userType is forwarded on submit.
vi.mock('@features/auth', () => ({
    useAuth: () => ({ user: { isRoot: () => true } }),
}))

vi.mock('@components/OperationContextBanner', () => ({
    OperationContextBanner: () => null,
}))

import UserFormPage from '@/pages/UserFormPage'

function renderEdit() {
    return render(
        <MemoryRouter initialEntries={['/users/u1/edit']}>
            <Routes>
                <Route path="/users/:id/edit" element={<UserFormPage />} />
                <Route path="/users" element={<div>users list</div>} />
            </Routes>
        </MemoryRouter>
    )
}

function renderCreate() {
    return render(
        <MemoryRouter initialEntries={['/users/create']}>
            <Routes>
                <Route path="/users/create" element={<UserFormPage />} />
                <Route path="/users" element={<div>users list</div>} />
            </Routes>
        </MemoryRouter>
    )
}

function fillRequiredCreateFields() {
    fireEvent.change(document.querySelector('#user-form-email')!, { target: { value: 'new@example.com' } })
    fireEvent.change(document.querySelector('#user-form-firstName')!, { target: { value: 'New' } })
    fireEvent.change(document.querySelector('#user-form-lastName')!, { target: { value: 'Person' } })
    fireEvent.change(document.querySelector('#user-form-password')!, { target: { value: 'password123' } })
}

function selectTenant(optionName: RegExp) {
    fireEvent.mouseDown(document.querySelector('#user-form-tenantId')!)
    fireEvent.click(screen.getByRole('option', { name: optionName }))
}

describe('UserFormPage — tenant validation (create)', () => {
    beforeEach(() => {
        updateUser.mockClear()
        createUser.mockClear()
    })

    it('shows "Please select a tenant" when the tenant is empty', async () => {
        const { container } = renderCreate()
        fillRequiredCreateFields()

        // Submit the form directly: the required select blocks the native
        // browser click path, but the zod resolver must still own the message.
        fireEvent.submit(container.querySelector('form')!)

        await waitFor(() => {
            expect(screen.getByText('Please select a tenant')).toBeTruthy()
        })
        expect(createUser).not.toHaveBeenCalled()
    })

    it('shows "Please select a tenant" when the tenant id is malformed', async () => {
        renderCreate()
        fillRequiredCreateFields()
        selectTenant(/Broken Tenant/)

        fireEvent.click(screen.getByRole('button', { name: /create user|kullanıcı oluştur/i }))

        await waitFor(() => {
            expect(screen.getByText('Please select a tenant')).toBeTruthy()
        })
        expect(createUser).not.toHaveBeenCalled()
    })

    it('accepts a seeded tenant id without RFC version/variant bits', async () => {
        renderCreate()
        fillRequiredCreateFields()
        selectTenant(/Acme/)

        fireEvent.click(screen.getByRole('button', { name: /create user|kullanıcı oluştur/i }))

        await waitFor(() => {
            expect(createUser).toHaveBeenCalledTimes(1)
        })
        expect(createUser.mock.calls[0][0].tenantId).toBe(SEEDED_TENANT_ID)
    })
})

describe('UserFormPage — user_type + roleIds wiring (edit)', () => {
    beforeEach(() => {
        updateUser.mockClear()
        createUser.mockClear()
    })

    it('renders a User Type select (not a conflated Role field)', () => {
        renderEdit()
        // The platform-tier field exists…
        expect(document.querySelector('#user-form-userType')).not.toBeNull()
        // …and the old conflated role field is gone.
        expect(document.querySelector('#user-form-role')).toBeNull()
    })

    it('pre-populates Assigned Roles from the user role names and submits role ids + userType', async () => {
        renderEdit()

        // The Editor role chip is pre-selected (name → id mapping).
        await waitFor(() => {
            expect(screen.getByText('Editor')).toBeTruthy()
        })

        // Submit the form via the Update button.
        const updateBtn = screen.getByRole('button', { name: /update user|kullanıcıyı güncelle/i })
        fireEvent.click(updateBtn)

        await waitFor(() => {
            expect(updateUser).toHaveBeenCalledTimes(1)
        })

        const [calledId, payload] = updateUser.mock.calls[0]
        expect(calledId).toBe('u1')
        // The decorative-no-more multi-select is wired into the payload…
        expect(payload.roleIds).toEqual(['role-editor'])
        // …and the ROOT caller's platform tier is forwarded.
        expect(payload.userType).toBe('TENANT_MEMBER')
        // The conflated single `role` string is not sent.
        expect(payload.role).toBeUndefined()
    })

    it('surfaces zod validation errors instead of rejecting the submit promise', async () => {
        renderEdit()

        await waitFor(() => {
            expect(screen.getByText('Editor')).toBeTruthy()
        })

        fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'E' } })
        fireEvent.click(screen.getByRole('button', { name: /update user|kullanıcıyı güncelle/i }))

        await waitFor(() => {
            expect(screen.getByText('First name must be at least 2 characters')).toBeTruthy()
        })
        expect(updateUser).not.toHaveBeenCalled()
    })
})
