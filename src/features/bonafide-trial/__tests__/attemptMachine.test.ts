import { describe, expect, it } from 'vitest'
import {
    ATTEMPT_FIELDS,
    createMachine,
    currentSlot,
    isComplete,
    landmarkKey,
    reduce,
    tallyByChallenge,
    validRows,
    type Action,
    type CaptureResult,
    type MachineState,
} from '../attemptMachine'
import { buildSchedule } from '../schedule'

const UTC = '2026-12-11T10:00:00Z'
const result = (completed: boolean): CaptureResult => ({
    completed,
    tCompleteMs: completed ? 1234.5 : null,
    frames: 100,
    faceFrames: 98,
    fps: 29.97,
    width: 640,
    height: 480,
    landmarksSha256: 'ab'.repeat(32),
    processingMs: 800,
})

function run(s: MachineState, ...actions: Action[]): MachineState {
    return actions.reduce(reduce, s)
}
const fresh = () => createMachine('20261211-P1', 'P1')

/** Play one attempt through countdown, capture and verdict. */
function play(s: MachineState, completed: boolean): MachineState {
    let n = run(s, { type: 'countdownDone' }, { type: 'captureDone', result: result(completed), utc: UTC }, { type: 'verdictDone' })
    if (n.phase === 'break') n = reduce(n, { type: 'breakDone' })
    return n
}

describe('attempt state machine', () => {
    it('starts at the first scheduled challenge in a countdown', () => {
        const s = fresh()
        expect(s.phase).toBe('countdown')
        expect(s.slots).toHaveLength(56)
        expect(currentSlot(s)?.challenge).toBe(buildSchedule('P1')[0].challenge)
    })

    it('takes one submission per attempt: a second capture result is ignored', () => {
        let s = run(fresh(), { type: 'countdownDone' }, { type: 'captureDone', result: result(true), utc: UTC })
        expect(s.rows).toHaveLength(1)
        const again = reduce(s, { type: 'captureDone', result: result(false), utc: UTC })
        expect(again).toBe(s)
        s = reduce(s, { type: 'verdictDone' })
        // and a result arriving in a countdown (before the window) is ignored too
        expect(reduce(s, { type: 'captureDone', result: result(true), utc: UTC })).toBe(s)
    })

    it('never retries a rejection: the cross is kept and the schedule moves on', () => {
        let s = fresh()
        const first = currentSlot(s)!
        s = play(s, false)
        expect(s.rows[0]).toMatchObject({ attempt: 0, issued: first.challenge, passed: false, outcome: 'CLIENT_NO_COMPLETION', excluded: false })
        expect(s.slots).toHaveLength(56)
        expect(s.cursor).toBe(1)
        expect(currentSlot(s)?.attempt).toBe(1)
    })

    it('excludes a void and appends the same challenge at the end, outside every round', () => {
        let s = run(fresh(), { type: 'countdownDone' })
        const voided = currentSlot(s)!
        s = reduce(s, { type: 'void', why: 'operator_void', utc: UTC })
        expect(s.rows[0]).toMatchObject({ excluded: true, exclusion: 'operator_void', outcome: 'EXCLUDED', passed: null, issued: voided.challenge })
        expect(s.slots).toHaveLength(57)
        const added = s.slots[56]
        expect(added).toEqual({ attempt: 56, round: 4, position: 0, challenge: voided.challenge })
        expect(s.replaces).toEqual({ 56: 0 })
        expect(s.phase).toBe('verdict')
        // the voided attempt is not repeated now: the next slot is the next scheduled one
        s = reduce(s, { type: 'verdictDone' })
        expect(currentSlot(s)?.attempt).toBe(1)
    })

    it('voids only inside the capture window, not in the countdown or after the verdict', () => {
        const before = fresh()
        expect(reduce(before, { type: 'void', why: 'operator_void', utc: UTC })).toBe(before)
        const inWindow = run(fresh(), { type: 'countdownDone' }, { type: 'void', why: 'operator_void', utc: UTC })
        expect(inWindow.rows).toHaveLength(1)
        const submitted = run(fresh(), { type: 'countdownDone' }, { type: 'captureDone', result: result(true), utc: UTC })
        expect(reduce(submitted, { type: 'void', why: 'operator_void', utc: UTC })).toBe(submitted)
    })

    it('runs the replacement after the last scheduled attempt and marks it as a replacement', () => {
        let s = fresh()
        s = run(s, { type: 'countdownDone' }, { type: 'void', why: 'camera_read', utc: UTC }, { type: 'verdictDone' })
        for (let i = 1; i < 56; i++) s = play(s, true)
        // the 57th slot, the appended challenge, is up and belongs to no round: no break before it
        expect(s.cursor).toBe(56)
        expect(s.phase).toBe('countdown')
        s = run(s, { type: 'countdownDone' }, { type: 'captureDone', result: result(true), utc: UTC })
        expect(s.rows[s.rows.length - 1]).toMatchObject({ attempt: 56, replaces: 0, round: 4 })
        s = reduce(s, { type: 'verdictDone' })
        expect(s.phase).toBe('finished')
        expect(isComplete(s)).toBe(true)
        expect(validRows(s)).toHaveLength(56)
        expect(s.rows).toHaveLength(57)
    })

    it('waits for the participant before each round after the first, and only there', () => {
        let s = fresh()
        const phasesBefore: string[] = []
        for (let i = 0; i < 55; i++) {
            s = run(s, { type: 'countdownDone' }, { type: 'captureDone', result: result(i % 2 === 0), utc: UTC }, { type: 'verdictDone' })
            phasesBefore.push(`${s.cursor}:${s.phase}`)
            if (s.phase === 'break') s = reduce(s, { type: 'breakDone' })
        }
        const breaks = phasesBefore.filter((p) => p.endsWith('break')).map((p) => Number(p.split(':')[0]))
        expect(breaks).toEqual([14, 28, 42])
        expect(s.cursor).toBe(55)
    })

    it('finishes after the last attempt and counts every challenge four times', () => {
        let s = fresh()
        for (let i = 0; i < 56; i++) s = play(s, i % 3 === 0)
        expect(s.phase).toBe('finished')
        expect(isComplete(s)).toBe(true)
        const tally = tallyByChallenge(s.rows)
        expect(tally).toHaveLength(14)
        expect(tally.every((x) => x.total === 4)).toBe(true)
        expect(tally.reduce((n, x) => n + x.passed, 0)).toBe(Math.ceil(56 / 3))
    })

    it('stops early without claiming completeness', () => {
        const s = reduce(play(fresh(), true), { type: 'stop', utc: UTC })
        expect(s.phase).toBe('finished')
        expect(s.stopped).toBe(true)
        expect(isComplete(s)).toBe(false)
        expect(reduce(s, { type: 'verdictDone' })).toBe(s)
    })

    it('a stop inside a window closes that attempt as excluded, reason stopped', () => {
        const s = run(play(fresh(), true), { type: 'countdownDone' }, { type: 'stop', utc: UTC })
        expect(s.rows).toHaveLength(2)
        expect(s.rows[1]).toMatchObject({ outcome: 'EXCLUDED', excluded: true, exclusion: 'stopped' })
        expect(s.phase).toBe('finished')
        expect(s.stopped).toBe(true)
    })

    it('writes rows with the bench field names only', () => {
        let s = play(fresh(), true)
        s = run(s, { type: 'countdownDone' }, { type: 'void', why: 'tab_hidden', utc: UTC })
        const allowed = new Set<string>(ATTEMPT_FIELDS)
        for (const row of s.rows) {
            for (const k of Object.keys(row)) expect(allowed.has(k)).toBe(true)
        }
        expect(s.rows[0]).toMatchObject({
            schema: 'fivtrial-attempt/1',
            session: '20261211-P1',
            participant: 'P1',
            passed: true,
            client_completed: true,
            completions: 1,
            t_complete_ms: 1234.5,
            verdicts: [{ t_complete_ms: 1234.5 }],
            frames: 100,
            face_frames: 98,
            window_ms: 4000,
            landmarks: landmarkKey(0),
            landmarks_sha256: 'ab'.repeat(32),
            excluded: false,
            exclusion: null,
            replaces: null,
            detectors: 'off',
        })
        expect(landmarkKey(7)).toBe('landmarks/a007.npz')
    })
})
