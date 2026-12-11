/**
 * The session's attempt state machine, free of React, camera and clock.
 *
 * It encodes the rules of `PROTOCOL.md` section 5 and nothing else:
 *
 *  - an attempt is `countdown` -> `capture` -> `verdict`; the capture closes with
 *    exactly ONE submission (`captureDone`); a second one is ignored;
 *  - a rejected attempt is never repeated: there is no retry path;
 *  - a technical void (or a camera failure) is kept as an excluded row and the
 *    same challenge is appended at the end of the schedule;
 *  - a break waits for the participant before the first attempt of a round
 *    (except the appended replacements, which belong to no round).
 *
 * Time stamps (`utc`) arrive in the actions, so every transition is a pure
 * function of (state, action) and the tests need no fake timers.
 */
import {
    ATTEMPT_SCHEMA,
    DEFAULT_ROUNDS,
    DEFAULT_SEED,
    WINDOW_MS,
} from './protocol'
import { FACE_CHALLENGES, buildSchedule, type FaceChallengeName, type Slot } from './schedule'

/** The fields of `bonafide/store.py` `ATTEMPT_FIELDS`, by the same names. */
export const ATTEMPT_FIELDS = [
    'schema', 'session', 'participant', 'attempt', 'round', 'position', 'issued',
    'outcome', 'passed', 'reason', 'client_completed', 'completions', 't_complete_ms',
    'verdicts', 'frames', 'face_frames', 'window_ms', 'capture_fps', 'width', 'height',
    'landmarks', 'landmarks_sha256', 'excluded', 'exclusion', 'replaces', 'utc',
    'scoring_ms', 'detectors',
] as const

/**
 * `outcome` of a browser row. The bench tool's `PASS` / `SERVER_REJECT` come
 * from the v2 server verifier, which a browser cannot run; here the outcome is
 * the web client engine's own decision, and `analyze --rescore` replaces it.
 */
export type ClientOutcome = 'CLIENT_COMPLETED' | 'CLIENT_NO_COMPLETION' | 'EXCLUDED'

export interface AttemptRow {
    schema: string
    session: string
    participant: string
    attempt: number
    round: number
    position: number
    issued: FaceChallengeName
    outcome: ClientOutcome
    /** The tick or cross the participant saw; null for an excluded attempt. */
    passed: boolean | null
    reason: string
    client_completed?: boolean
    completions?: number
    t_complete_ms?: number | null
    verdicts?: Array<{ t_complete_ms: number }>
    frames?: number
    face_frames?: number
    window_ms: number
    capture_fps?: number
    width?: number
    height?: number
    landmarks?: string
    landmarks_sha256?: string
    excluded: boolean
    exclusion: string | null
    replaces: number | null
    utc: string
    scoring_ms?: number
    detectors?: string
}

/** What the capture of one window produced, before it becomes a row. */
export interface CaptureResult {
    completed: boolean
    /** Time of the engine's completion, ms from the window's first frame. */
    tCompleteMs: number | null
    frames: number
    faceFrames: number
    fps: number
    width: number
    height: number
    landmarksSha256: string
    /** Engine and detector time spent in the window, ms. */
    processingMs: number
}

export type Phase = 'countdown' | 'capture' | 'verdict' | 'break' | 'finished'

export interface MachineState {
    session: string
    participant: string
    seed: number
    rounds: number
    scheduledCount: number
    slots: Slot[]
    cursor: number
    phase: Phase
    rows: AttemptRow[]
    /** appended attempt index -> the excluded attempt it replaces */
    replaces: Record<number, number>
    /** The last closed row, shown as the tick, the cross or the void. */
    lastRow: AttemptRow | null
    stopped: boolean
}

export type Action =
    | { type: 'countdownDone' }
    | { type: 'captureDone'; result: CaptureResult; utc: string }
    | { type: 'void'; why: string; utc: string }
    | { type: 'verdictDone' }
    | { type: 'breakDone' }
    | { type: 'stop'; utc: string }

export function landmarkKey(attempt: number): string {
    return `landmarks/a${String(attempt).padStart(3, '0')}.npz`
}

export function createMachine(
    session: string,
    participant: string,
    rounds: number = DEFAULT_ROUNDS,
    seed: number = DEFAULT_SEED,
    slots: Slot[] = buildSchedule(participant, rounds, seed),
): MachineState {
    return {
        session,
        participant,
        seed,
        rounds,
        scheduledCount: slots.length,
        slots,
        cursor: 0,
        phase: 'countdown',
        rows: [],
        replaces: {},
        lastRow: null,
        stopped: false,
    }
}

export function currentSlot(s: MachineState): Slot | null {
    return s.phase === 'finished' ? null : (s.slots[s.cursor] ?? null)
}

function baseRow(s: MachineState, slot: Slot, utc: string) {
    return {
        schema: ATTEMPT_SCHEMA,
        session: s.session,
        participant: s.participant,
        attempt: slot.attempt,
        round: slot.round,
        position: slot.position,
        issued: slot.challenge,
        window_ms: WINDOW_MS,
        replaces: s.replaces[slot.attempt] ?? null,
        utc,
    }
}

/** The row of a submitted attempt (`capture.attempt_row`). */
export function attemptRow(s: MachineState, slot: Slot, r: CaptureResult, utc: string): AttemptRow {
    return {
        ...baseRow(s, slot, utc),
        outcome: r.completed ? 'CLIENT_COMPLETED' : 'CLIENT_NO_COMPLETION',
        passed: r.completed,
        reason: r.completed ? '' : 'no_client_completion',
        client_completed: r.completed,
        completions: r.completed ? 1 : 0,
        t_complete_ms: r.completed ? r.tCompleteMs : null,
        verdicts: r.completed && r.tCompleteMs !== null ? [{ t_complete_ms: r.tCompleteMs }] : [],
        frames: r.frames,
        face_frames: r.faceFrames,
        capture_fps: Math.round(r.fps * 1000) / 1000,
        width: r.width,
        height: r.height,
        landmarks: landmarkKey(slot.attempt),
        landmarks_sha256: r.landmarksSha256,
        excluded: false,
        exclusion: null,
        scoring_ms: Math.round(r.processingMs * 10) / 10,
        detectors: 'off',
    }
}

/** The row of a voided attempt (`capture.excluded_row`). */
export function excludedRow(s: MachineState, slot: Slot, why: string, utc: string): AttemptRow {
    return {
        ...baseRow(s, slot, utc),
        outcome: 'EXCLUDED',
        passed: null,
        reason: '',
        excluded: true,
        exclusion: why,
    }
}

function afterVerdict(s: MachineState): MachineState {
    const next = s.cursor + 1
    if (next >= s.slots.length) return { ...s, cursor: next, phase: 'finished' }
    const slot = s.slots[next]
    // `slot.position === 0 && attempt > 0 && round < rounds` of capture.run_session.
    const breakBefore = slot.position === 0 && slot.attempt > 0 && slot.round < s.rounds
    return { ...s, cursor: next, phase: breakBefore ? 'break' : 'countdown' }
}

export function reduce(s: MachineState, a: Action): MachineState {
    switch (a.type) {
        case 'countdownDone':
            return s.phase === 'countdown' ? { ...s, phase: 'capture' } : s

        case 'captureDone': {
            // One submission: only an open capture can be closed, once.
            if (s.phase !== 'capture') return s
            const slot = s.slots[s.cursor]
            const row = attemptRow(s, slot, a.result, a.utc)
            return { ...s, rows: [...s.rows, row], lastRow: row, phase: 'verdict' }
        }

        case 'void': {
            // A technical void is read only inside the window (capture.py reads the key there).
            if (s.phase !== 'capture') return s
            const slot = s.slots[s.cursor]
            const row = excludedRow(s, slot, a.why, a.utc)
            // The same challenge, appended at the end, outside every round.
            const added: Slot = {
                attempt: s.slots.length,
                round: s.rounds,
                position: s.slots.length - s.scheduledCount,
                challenge: slot.challenge,
            }
            return {
                ...s,
                slots: [...s.slots, added],
                replaces: { ...s.replaces, [added.attempt]: slot.attempt },
                rows: [...s.rows, row],
                lastRow: row,
                phase: 'verdict',
            }
        }

        case 'verdictDone':
            return s.phase === 'verdict' ? afterVerdict(s) : s

        case 'breakDone':
            return s.phase === 'break' ? { ...s, phase: 'countdown' } : s

        case 'stop': {
            if (s.phase === 'finished') return s
            // A stop inside a window closes that attempt as an excluded row, reason "stopped".
            if (s.phase === 'capture') {
                const row = excludedRow(s, s.slots[s.cursor], 'stopped', a.utc)
                return { ...s, rows: [...s.rows, row], lastRow: row, phase: 'finished', stopped: true }
            }
            return { ...s, phase: 'finished', stopped: true }
        }
    }
}

// ---------------------------------------------------------------------------
// Read models
// ---------------------------------------------------------------------------

export function validRows(s: Pick<MachineState, 'rows'>): AttemptRow[] {
    return s.rows.filter((r) => !r.excluded)
}

/** The session ran every scheduled attempt and was not stopped early. */
export function isComplete(s: MachineState): boolean {
    return !s.stopped && validRows(s).length >= s.scheduledCount
}

export interface ChallengeTally {
    challenge: FaceChallengeName
    passed: number
    total: number
}

/** Passed over submitted, per challenge, in the contract's order. */
export function tallyByChallenge(rows: readonly AttemptRow[]): ChallengeTally[] {
    return FACE_CHALLENGES.map((challenge) => {
        const mine = rows.filter((r) => !r.excluded && r.issued === challenge)
        return { challenge, passed: mine.filter((r) => r.passed).length, total: mine.length }
    })
}
