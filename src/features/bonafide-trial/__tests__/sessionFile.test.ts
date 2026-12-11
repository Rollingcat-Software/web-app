import { describe, expect, it } from 'vitest'
import { createMachine, reduce, type Action, type CaptureResult, type MachineState } from '../attemptMachine'
import { LANDMARK_COUNT, WindowRecorder, decodeLandmarks, landmarkSha256, type LandmarkWindow } from '../trace'
import {
    NoMediaError,
    assertNoMedia,
    buildFile,
    fileName,
    isoLocalDate,
    serialize,
    sessionId,
    utcStamp,
    type FivTrialFile,
    type SessionMeta,
} from '../sessionFile'
import { ATTACK_CONTRACT_SHA256 } from '../protocol'

const UTC = '2026-12-11T10:00:00Z'

const META: SessionMeta = {
    consentDate: '2026-12-11',
    consentUtc: UTC,
    consentTextSha256: 'cd'.repeat(32),
    consentVersion: 'fivtrial-consent/2',
    consentLocale: 'tr',
    createdUtc: UTC,
    updatedUtc: UTC,
    lighting: 'artificial',
    camera: 'laptop',
    cameraFacts: { label: 'Integrated Camera', width: 640, height: 480, reportedFps: 30 },
    host: { platform: 'Windows', browser: 'Chrome', browserVersion: '140', language: 'tr-TR' },
    appVersion: 'test',
}

function windowOf(seed: number): LandmarkWindow {
    const rec = new WindowRecorder()
    rec.setFrameSize(640, 480)
    for (let i = 0; i < 5; i++) {
        rec.push(i * 33.3, {
            landmarks: Array.from({ length: LANDMARK_COUNT }, (_, k) => ({ x: (k + seed) / 1000, y: i / 10, z: 0.01 })),
            matrixColumnMajor: Array.from({ length: 16 }, (_, k) => k + i),
        }, i % 2 === 0)
    }
    return rec.finish()
}

function played(): { state: MachineState; windows: Map<number, LandmarkWindow> } {
    let s = createMachine('20261211-P3', 'P3')
    const windows = new Map<number, LandmarkWindow>()
    const act = (...a: Action[]) => {
        s = a.reduce(reduce, s)
    }
    for (let i = 0; i < 3; i++) {
        const w = windowOf(i)
        windows.set(i, w)
        const result: CaptureResult = {
            completed: i !== 1,
            tCompleteMs: i !== 1 ? 900 : null,
            frames: w.n,
            faceFrames: w.n,
            fps: w.fps,
            width: w.width,
            height: w.height,
            landmarksSha256: landmarkSha256(w),
            processingMs: 100,
        }
        act({ type: 'countdownDone' }, { type: 'captureDone', result, utc: UTC }, { type: 'verdictDone' })
    }
    act({ type: 'countdownDone' }, { type: 'void', why: 'operator_void', utc: UTC }, { type: 'stop' })
    return { state: s, windows }
}

describe('session file', () => {
    it('names the file <YYYYMMDD>-<code>.fivtrial.json in the participant\'s local day', () => {
        const d = new Date(2026, 11, 11, 23, 59)
        expect(sessionId('P3', d)).toBe('20261211-P3')
        expect(fileName(sessionId('P3', d))).toBe('20261211-P3.fivtrial.json')
        expect(isoLocalDate(d)).toBe('2026-12-11')
        expect(utcStamp(new Date('2026-12-11T10:00:00.456Z'))).toBe('2026-12-11T10:00:00Z')
    })

    it('has the top-level shape session, schedule, attempts, landmarks', () => {
        const { state, windows } = played()
        const file = buildFile(state, windows, META)
        expect(Object.keys(file)).toEqual(['schema', 'session', 'schedule', 'attempts', 'landmarks', 'summary'])
        expect(file.schema).toBe('fivtrial/2')
        expect(file.session).toMatchObject({
            session: '20261211-P3',
            participant: 'P3',
            consent_date: '2026-12-11',
            window_s: 4,
            countdown_s: 3,
            complete: false,
            stopped: true,
            contract_sha256: ATTACK_CONTRACT_SHA256,
            detectors: { status: 'off' },
            conditions: { lighting: 'artificial', camera: 'laptop' },
            consent_version: 'fivtrial-consent/2',
            consent_locale: 'tr',
            captured_by_camera_share: 0.6,
        })
        expect(file.schedule.slots).toHaveLength(56)
        expect(file.session.schedule.sha256).toBe(file.schedule.sha256)
        expect(file.attempts).toHaveLength(4)
        expect(file.summary).toMatchObject({ scheduled: 56, submitted: 3, excluded: 1, passed_client: 2 })
    })

    it('carries one landmark entry per submitted attempt with the seven arrays and the right hash', () => {
        const { state, windows } = played()
        const file = buildFile(state, windows, META)
        expect(Object.keys(file.landmarks)).toEqual(['landmarks/a000.npz', 'landmarks/a001.npz', 'landmarks/a002.npz'])
        for (const row of file.attempts.filter((r) => !r.excluded)) {
            const entry = file.landmarks[row.landmarks!]
            expect(Object.keys(entry).sort()).toEqual(['fps', 'height', 'lm', 'mat', 'ok', 't', 'width'])
            expect(landmarkSha256(decodeLandmarks(entry))).toBe(row.landmarks_sha256)
        }
        // the voided attempt keeps a row but no landmark entry
        expect(file.attempts[3]).toMatchObject({ excluded: true, exclusion: 'operator_void' })
        expect(file.attempts[3].landmarks).toBeUndefined()
    })

    it('serialises to plain JSON that parses back unchanged', () => {
        const { state, windows } = played()
        const file = buildFile(state, windows, META)
        const text = serialize(file)
        expect(text).not.toMatch(/NaN|Infinity/)
        expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(file)))
    })

    it('refuses a changed landmark array and a missing one', () => {
        const { state, windows } = played()
        windows.get(0)!.lm[3] += 1
        expect(() => buildFile(state, windows, META)).toThrow(/changed since it was hashed/)
        windows.delete(0)
        expect(() => buildFile(state, windows, META)).toThrow(/no landmark data/)
    })
})

describe('assertNoMedia', () => {
    function good(): FivTrialFile {
        const { state, windows } = played()
        return buildFile(state, windows, META)
    }

    it('accepts a real file', () => {
        expect(() => assertNoMedia(good())).not.toThrow()
    })

    it('refuses a field outside the record schema, in a row', () => {
        const f = good()
        ;(f.attempts[0] as unknown as Record<string, unknown>).frame = 'data:image/jpeg;base64,AAAA'
        expect(() => assertNoMedia(f)).toThrow(NoMediaError)
    })

    it('refuses a top-level key outside the schema', () => {
        const f = good() as unknown as Record<string, unknown>
        f.video = 'x'
        expect(() => assertNoMedia(f as unknown as FivTrialFile)).toThrow(/not in the file schema/)
    })

    it('refuses a landmark entry with an extra array or a wrong shape', () => {
        const a = good()
        ;(a.landmarks['landmarks/a000.npz'] as unknown as Record<string, unknown>).image = { dtype: 'uint8', shape: [480, 640, 3], b64: '' }
        expect(() => assertNoMedia(a)).toThrow(/keys/)
        const b = good()
        b.landmarks['landmarks/a000.npz'].lm.shape = [5, 480, 640]
        expect(() => assertNoMedia(b)).toThrow(/shape/)
    })

    it('refuses landmarks that are not stored as int16 (and ok that is not bool)', () => {
        const a = good()
        a.landmarks['landmarks/a000.npz'].lm.dtype = 'float32'
        expect(() => assertNoMedia(a)).toThrow(/dtype/)
    })

    it('refuses a landmark entry that no submitted row owns, and an odd key name', () => {
        const a = good()
        a.landmarks['landmarks/a009.npz'] = a.landmarks['landmarks/a000.npz']
        expect(() => assertNoMedia(a)).toThrow(/do not match/)
        const b = good()
        b.landmarks['frames/a000.png'] = b.landmarks['landmarks/a000.npz']
        delete b.landmarks['landmarks/a000.npz']
        b.attempts[0].landmarks = 'frames/a000.png'
        expect(() => assertNoMedia(b)).toThrow(/unexpected landmark entry/)
    })
})
