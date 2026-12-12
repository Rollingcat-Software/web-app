/**
 * The seeded, balanced challenge schedule of one participant's session.
 *
 * A port of `bonafide/schedule.py` (fivucsas-papers, Paper B): `rounds` blocks,
 * each a fresh `random.Random(participantSeed).shuffle` of the 14 face
 * challenges; when a block would start with the challenge that ended the
 * previous block, its first two entries are swapped. The participant seed is the
 * first 8 bytes of SHA-256 of `"<seed>:<code>"`, big-endian. `schedule.test.ts`
 * pins the order and the document hash against values computed by the Python.
 */
import { ChallengeType } from '@/lib/biometric-engine/types'
import { PythonRandom } from './pythonRandom'
import { sha256First64, sha256Hex } from './sha256'
import {
    ATTACK_CONTRACT_SHA256,
    DEFAULT_ROUNDS,
    DEFAULT_SEED,
    PARTICIPANT_RE,
    SCHEDULE_SCHEMA,
} from './protocol'

/** Server challenge names, in the attack contract's order (`bx7.challenges.FACE_CHALLENGES`). */
export const FACE_CHALLENGES = [
    'BLINK',
    'CLOSE_LEFT_EYE',
    'CLOSE_RIGHT_EYE',
    'SMILE',
    'OPEN_MOUTH',
    'TURN_LEFT',
    'TURN_RIGHT',
    'LOOK_UP',
    'LOOK_DOWN',
    'RAISE_EYEBROWS',
    'RAISE_LEFT_BROW',
    'RAISE_RIGHT_BROW',
    'NOD',
    'SHAKE_HEAD',
] as const

export type FaceChallengeName = (typeof FACE_CHALLENGES)[number]

/** The server name of a challenge to the engine's own `ChallengeType`. */
export const SERVER_TO_ENGINE: Record<FaceChallengeName, ChallengeType> = {
    BLINK: ChallengeType.BLINK,
    CLOSE_LEFT_EYE: ChallengeType.CLOSE_LEFT,
    CLOSE_RIGHT_EYE: ChallengeType.CLOSE_RIGHT,
    SMILE: ChallengeType.SMILE,
    OPEN_MOUTH: ChallengeType.OPEN_MOUTH,
    TURN_LEFT: ChallengeType.TURN_LEFT,
    TURN_RIGHT: ChallengeType.TURN_RIGHT,
    LOOK_UP: ChallengeType.LOOK_UP,
    LOOK_DOWN: ChallengeType.LOOK_DOWN,
    RAISE_EYEBROWS: ChallengeType.RAISE_BOTH_BROWS,
    RAISE_LEFT_BROW: ChallengeType.RAISE_LEFT_BROW,
    RAISE_RIGHT_BROW: ChallengeType.RAISE_RIGHT_BROW,
    NOD: ChallengeType.NOD,
    SHAKE_HEAD: ChallengeType.SHAKE_HEAD,
}

/** i18n key root of each challenge's product title (`biometricPuzzle.puzzles.*`). */
export const CHALLENGE_I18N_KEY: Record<FaceChallengeName, string> = {
    BLINK: 'face_blink',
    CLOSE_LEFT_EYE: 'face_close_left',
    CLOSE_RIGHT_EYE: 'face_close_right',
    SMILE: 'face_smile',
    OPEN_MOUTH: 'face_open_mouth',
    TURN_LEFT: 'face_turn_left',
    TURN_RIGHT: 'face_turn_right',
    LOOK_UP: 'face_look_up',
    LOOK_DOWN: 'face_look_down',
    RAISE_EYEBROWS: 'face_raise_both_brows',
    RAISE_LEFT_BROW: 'face_raise_left_brow',
    RAISE_RIGHT_BROW: 'face_raise_right_brow',
    NOD: 'face_nod',
    SHAKE_HEAD: 'face_shake_head',
}

export interface Slot {
    /** 0-based position in the session. */
    attempt: number
    /** 0-based block. */
    round: number
    /** 0-based position inside the block. */
    position: number
    /** Server challenge name. */
    challenge: FaceChallengeName
}

export interface ScheduleDocument {
    schema: string
    participant: string
    seed: number
    rounds: number
    challenges: readonly FaceChallengeName[]
    contract_sha256: string
    rule: string
    slots: Slot[]
    sha256: string
}

export function isParticipantCode(code: string): boolean {
    return PARTICIPANT_RE.test(code)
}

export function checkParticipant(code: string): string {
    if (!isParticipantCode(code)) {
        throw new Error(`participant must be a pseudonymous code like P1..P99, got ${JSON.stringify(code)}`)
    }
    return code
}

/** The seed of one participant's stream (`schedule.participant_seed`). */
export function participantSeed(seed: number, participant: string): bigint {
    return sha256First64(`${Math.trunc(seed)}:${participant}`)
}

/** The balanced schedule: `rounds` shuffled blocks of every challenge. */
export function buildSchedule(
    participant: string,
    rounds: number = DEFAULT_ROUNDS,
    seed: number = DEFAULT_SEED,
    challenges: readonly FaceChallengeName[] = FACE_CHALLENGES,
): Slot[] {
    checkParticipant(participant)
    if (rounds < 1) throw new Error('rounds must be at least 1')
    if (new Set(challenges).size !== challenges.length || challenges.length < 2) {
        throw new Error('challenges must be at least two distinct names')
    }
    const rng = new PythonRandom(participantSeed(seed, participant))
    const slots: Slot[] = []
    let previous: FaceChallengeName | null = null
    for (let r = 0; r < rounds; r++) {
        const block = [...challenges]
        rng.shuffle(block)
        if (block[0] === previous) {
            const tmp = block[0]
            block[0] = block[1]
            block[1] = tmp
        }
        block.forEach((challenge, position) => {
            slots.push({ attempt: slots.length, round: r, position, challenge })
        })
        previous = block[block.length - 1]
    }
    return slots
}

/** `json.dumps(rows, sort_keys=True, separators=(",", ":"))` of the slot rows. */
export function canonicalSlots(slots: readonly Slot[]): string {
    const rows = slots.map(
        (s) =>
            `{"attempt":${s.attempt},"challenge":${JSON.stringify(s.challenge)},` +
            `"position":${s.position},"round":${s.round}}`,
    )
    return `[${rows.join(',')}]`
}

/** The schedule document, with the same hash the Python document carries. */
export function scheduleDocument(
    participant: string,
    rounds: number = DEFAULT_ROUNDS,
    seed: number = DEFAULT_SEED,
): ScheduleDocument {
    const slots = buildSchedule(participant, rounds, seed)
    return {
        schema: SCHEDULE_SCHEMA,
        participant,
        seed: Math.trunc(seed),
        rounds,
        challenges: FACE_CHALLENGES,
        contract_sha256: ATTACK_CONTRACT_SHA256,
        rule:
            'block randomization: each round is random.Random(sha256(seed:code)).shuffle of the ' +
            '14 face challenges; first two swapped when a round would repeat the previous challenge',
        slots,
        sha256: sha256Hex(canonicalSlots(slots)),
    }
}

export function challengeCounts(slots: readonly Slot[]): Record<FaceChallengeName, number> {
    const out = Object.fromEntries(FACE_CHALLENGES.map((c) => [c, 0])) as Record<FaceChallengeName, number>
    for (const s of slots) out[s.challenge] += 1
    return out
}
