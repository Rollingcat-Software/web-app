import { describe, expect, it } from 'vitest'
import { faceChallengeToServerAction } from '@/features/biometric-puzzles/puzzleServerAction'
import fixture from './fixtures/schedule-python.json'
import {
    FACE_CHALLENGES,
    SERVER_TO_ENGINE,
    buildSchedule,
    challengeCounts,
    participantSeed,
    scheduleDocument,
} from '../schedule'
import { PythonRandom } from '../pythonRandom'
import { sha256Hex } from '../sha256'
import { ATTACK_CONTRACT_SHA256 } from '../protocol'

describe('sha256', () => {
    it('matches the FIPS 180-4 test vectors', () => {
        expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
        expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
        expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
            '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
        )
        expect(sha256Hex(new Uint8Array(1_000_000).fill(0x61))).toBe(
            'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
        )
    })
})

describe('PythonRandom', () => {
    it('reproduces CPython random.Random(seed) for a small and a 64-bit seed', () => {
        // Values computed with CPython 3.12: random.Random(1).getrandbits(32) x3,
        // random.Random(2**63 + 12345).getrandbits(32) x2.
        const a = new PythonRandom(1n)
        expect([a.getrandbits(32), a.getrandbits(32), a.getrandbits(32)]).toEqual([
            577090037, 2444712010, 3639700191,
        ])
        const b = new PythonRandom(2n ** 63n + 12345n)
        expect([b.getrandbits(32), b.getrandbits(32)]).toEqual([1308997459, 1668775168])
    })
})

describe('schedule port', () => {
    it('has the contract hash of the attack battery', () => {
        expect(ATTACK_CONTRACT_SHA256).toBe(fixture.contract_sha256)
    })

    for (const c of fixture.cases) {
        it(`${c.participant} with seed ${c.seed} issues the same 56 challenges as schedule.py`, () => {
            expect(participantSeed(c.seed, c.participant).toString()).toBe(c.participantSeed)
            const slots = buildSchedule(c.participant, c.rounds, c.seed)
            expect(slots.map((s) => s.challenge)).toEqual(c.order)
            expect(scheduleDocument(c.participant, c.rounds, c.seed).sha256).toBe(c.sha256)
        })
    }

    it('is balanced: 4 rounds of all 14 challenges, never twice in a row', () => {
        for (const code of ['P1', 'P2', 'P3', 'P4', 'P17']) {
            const slots = buildSchedule(code)
            expect(slots).toHaveLength(56)
            expect(Object.values(challengeCounts(slots))).toEqual(Array(14).fill(4))
            for (let r = 0; r < 4; r++) {
                const block = slots.filter((s) => s.round === r).map((s) => s.challenge)
                expect([...block].sort()).toEqual([...FACE_CHALLENGES].sort())
            }
            slots.forEach((s, i) => {
                expect(s.attempt).toBe(i)
                if (i > 0) expect(s.challenge).not.toBe(slots[i - 1].challenge)
            })
        }
    })

    it('refuses anything that is not a pseudonymous code', () => {
        for (const bad of ['', 'p1', 'P0', 'P100', 'Ahmet', 'P1 ', 'P01']) {
            expect(() => buildSchedule(bad)).toThrow()
        }
    })

    it('maps every server challenge to an engine challenge with the same server action', () => {
        for (const name of FACE_CHALLENGES) {
            const action = faceChallengeToServerAction(SERVER_TO_ENGINE[name])
            expect(action?.toUpperCase()).toBe(name)
        }
    })
})
