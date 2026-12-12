/**
 * The one file a session produces: `<YYYYMMDD>-<code>.fivtrial.json`.
 *
 * It carries what the bench's session folder carries, in one JSON document:
 * `session` (session.json), `schedule` (schedule.json), `attempts`
 * (attempts.jsonl) and `landmarks` (landmarks/aNNN.npz, one entry per submitted
 * attempt, base64 of the little-endian arrays). Nothing is uploaded; the page
 * hands the file to the browser's download and tells the participant to send it
 * to the session lead.
 *
 * Like `store.py`, the writer refuses anything that is not part of the record
 * (`assertNoMedia`): only the whitelisted row fields, only landmark entries
 * with the seven arrays at their shapes.
 */
import {
    ATTACK_CONTRACT_SHA256,
    COUNTDOWN_MS,
    FILE_SCHEMA,
    LANDMARKER_OPTIONS,
    SESSION_SCHEMA,
    TOOL_VERSION,
    WINDOW_MS,
} from './protocol'
import { ATTEMPT_FIELDS, isComplete, tallyByChallenge, validRows, type AttemptRow, type MachineState } from './attemptMachine'
import { scheduleDocument, type ScheduleDocument } from './schedule'
import { LANDMARK_COUNT, encodeLandmarks, landmarkSha256, type EncodedLandmarks, type LandmarkWindow } from './trace'

/** The seven arrays of a landmark archive (`store.LANDMARK_KEYS`) and nothing else. */
export const LANDMARK_KEYS = ['t', 'lm', 'mat', 'ok', 'fps', 'width', 'height'] as const

export const TOP_LEVEL_KEYS = ['schema', 'session', 'schedule', 'attempts', 'landmarks', 'summary'] as const

/** A row is small structured data; anything larger is refused as a likely payload. */
export const MAX_ROW_BYTES = 256 * 1024

export type Lighting = 'daylight' | 'artificial' | 'mixed'
export type CameraKind = 'laptop' | 'usb'

export interface CameraFacts {
    label: string
    width: number
    height: number
    reportedFps: number
}

export interface HostFacts {
    platform: string
    browser: string | null
    browserVersion: string | null
    language: string | null
}

/** What the page knows about the run, besides the machine state and the arrays. */
export interface SessionMeta {
    consentDate: string
    consentUtc: string
    consentTextSha256: string
    consentVersion: string
    consentLocale: string
    createdUtc: string
    updatedUtc: string
    lighting: Lighting | null
    camera: CameraKind | null
    cameraFacts: CameraFacts | null
    host: HostFacts
    appVersion: string
}

export interface SessionDocument {
    schema: string
    tool: string
    session: string
    participant: string
    dry_run: false
    consent_date: string
    consent_utc: string
    consent_text_sha256: string
    consent_version: string
    consent_locale: string
    created_utc: string
    updated_utc: string
    window_s: number
    countdown_s: number
    complete: boolean
    stopped: boolean
    source: Record<string, unknown>
    schedule: { seed: number; rounds: number; sha256: string }
    contract_sha256: string
    engine: Record<string, unknown>
    landmarker: Record<string, unknown>
    detectors: Record<string, unknown>
    host: HostFacts
    conditions: { lighting: Lighting | null; camera: CameraKind | null }
    landmark_unit: string
    captured_by_camera_share: number | null
    landmark_hash_rule: string
    records: string
}

export interface FivTrialFile {
    schema: string
    session: SessionDocument
    schedule: ScheduleDocument
    attempts: AttemptRow[]
    landmarks: Record<string, EncodedLandmarks>
    summary: {
        scheduled: number
        submitted: number
        excluded: number
        passed_client: number
        per_challenge: Array<{ challenge: string; passed: number; total: number }>
    }
}

export class NoMediaError extends Error {}

export function localDay(d: Date): string {
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}

/** `<YYYYMMDD>-<code>` in the participant's local day, as the bench's `default_session`. */
export function sessionId(code: string, d: Date = new Date()): string {
    return `${localDay(d)}-${code}`
}

export function fileName(session: string): string {
    return `${session}.fivtrial.json`
}

export function utcStamp(d: Date = new Date()): string {
    return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** `YYYY-MM-DD` in the participant's local day (the consent date). */
export function isoLocalDate(d: Date = new Date()): string {
    const day = localDay(d)
    return `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`
}

export function buildSessionDocument(
    state: MachineState,
    meta: SessionMeta,
    schedule: ScheduleDocument,
    capturedShare: number | null,
): SessionDocument {
    const facts = meta.cameraFacts
    return {
        schema: SESSION_SCHEMA,
        tool: TOOL_VERSION,
        session: state.session,
        participant: state.participant,
        dry_run: false,
        consent_date: meta.consentDate,
        consent_utc: meta.consentUtc,
        consent_text_sha256: meta.consentTextSha256,
        consent_version: meta.consentVersion,
        consent_locale: meta.consentLocale,
        created_utc: meta.createdUtc,
        updated_utc: meta.updatedUtc,
        window_s: WINDOW_MS / 1000,
        countdown_s: COUNTDOWN_MS / 1000,
        complete: isComplete(state),
        stopped: state.stopped,
        source: {
            kind: 'browser-camera',
            requested: { width: 640, height: 480, facingMode: 'user' },
            width: facts?.width ?? null,
            height: facts?.height ?? null,
            reported_fps: facts?.reportedFps ?? null,
            label: facts?.label ?? null,
        },
        schedule: { seed: state.seed, rounds: state.rounds, sha256: schedule.sha256 },
        contract_sha256: ATTACK_CONTRACT_SHA256,
        engine: {
            name: 'fivucsas web client engine (BiometricPuzzle + FaceDetector)',
            app_version: meta.appVersion,
            verdict: 'client engine only: outcome CLIENT_COMPLETED is the browser engine, not the v2 server verifier',
            completions: 'at most one per attempt; the engine stops at its first completion, the window keeps recording',
            return_tail: 'not waited for: a turn or look completes without the return the server asks for',
            timestamps: 'ms from the first frame of the window, frame capture time (requestVideoFrameCallback) or processing time',
        },
        landmarker: {
            options: LANDMARKER_OPTIONS,
            per_attempt_tracker: false,
            note: 'one shared tracker for the whole session, delegate chosen by the browser (GPU or CPU)',
        },
        detectors: {
            status: 'off',
            reason: 'passive detectors need pixels; the page never keeps a frame, so none ran',
        },
        host: meta.host,
        conditions: { lighting: meta.lighting, camera: meta.camera },
        landmark_unit:
            'lm is int16 in units of 1e-4 of a normalised image coordinate, clamped to +-20000; a frame without a face is zero in lm with ok 0',
        captured_by_camera_share: capturedShare,
        landmark_hash_rule:
            'sha256 over the little-endian bytes of the stored arrays of one attempt: t(f8) lm(i2) mat(f8) ok(u1) then fps(f8) width(i8) height(i8)',
        records: 'codes, outcomes, timings, counts and landmark arrays; no frame, image or video',
    }
}

export function buildFile(
    state: MachineState,
    windows: ReadonlyMap<number, LandmarkWindow>,
    meta: SessionMeta,
): FivTrialFile {
    const schedule = scheduleDocument(state.participant, state.rounds, state.seed)
    const landmarks: Record<string, EncodedLandmarks> = {}
    for (const row of state.rows) {
        if (row.excluded || !row.landmarks) continue
        const w = windows.get(row.attempt)
        if (!w) throw new Error(`no landmark data kept for attempt ${row.attempt}`)
        if (landmarkSha256(w) !== row.landmarks_sha256) {
            throw new Error(`landmark data of attempt ${row.attempt} changed since it was hashed`)
        }
        landmarks[row.landmarks] = encodeLandmarks(w)
    }
    // Share of the window frames whose time came from the camera's own clock, over the submitted attempts.
    let framesTotal = 0
    let cameraTotal = 0
    for (const row of state.rows) {
        if (row.excluded) continue
        const w = windows.get(row.attempt)
        framesTotal += w?.n ?? 0
        cameraTotal += w?.cameraFrames ?? 0
    }
    const capturedShare = framesTotal > 0 ? Math.round((cameraTotal / framesTotal) * 10000) / 10000 : null
    const valid = validRows(state)
    const file: FivTrialFile = {
        schema: FILE_SCHEMA,
        session: buildSessionDocument(state, meta, schedule, capturedShare),
        schedule,
        attempts: state.rows,
        landmarks,
        summary: {
            scheduled: state.scheduledCount,
            submitted: valid.length,
            excluded: state.rows.length - valid.length,
            passed_client: valid.filter((r) => r.passed).length,
            per_challenge: tallyByChallenge(state.rows),
        },
    }
    assertNoMedia(file)
    return file
}

/**
 * The browser twin of `store.assert_no_media`: only the record's top-level keys,
 * only whitelisted row fields, only landmark entries with the seven arrays at
 * their shapes, and one landmark entry per submitted row.
 */
export function assertNoMedia(file: FivTrialFile): void {
    const extraTop = Object.keys(file).filter((k) => !(TOP_LEVEL_KEYS as readonly string[]).includes(k))
    if (extraTop.length) throw new NoMediaError(`key(s) not in the file schema: ${extraTop.join(', ')}`)
    const allowed = new Set<string>(ATTEMPT_FIELDS)
    for (const row of file.attempts) {
        const extra = Object.keys(row).filter((k) => !allowed.has(k))
        if (extra.length) throw new NoMediaError(`field(s) not in the record schema: ${extra.join(', ')}`)
        if (JSON.stringify(row).length > MAX_ROW_BYTES) throw new NoMediaError('attempt row is too large')
    }
    const wanted = new Set(file.attempts.filter((r) => !r.excluded).map((r) => r.landmarks))
    const have = new Set(Object.keys(file.landmarks))
    if (wanted.size !== have.size || [...wanted].some((k) => !have.has(k as string))) {
        throw new NoMediaError('landmark entries do not match the submitted attempts')
    }
    for (const [key, entry] of Object.entries(file.landmarks)) {
        if (!/^landmarks\/a\d{3,4}\.npz$/.test(key)) throw new NoMediaError(`unexpected landmark entry: ${key}`)
        const keys = Object.keys(entry).sort()
        if (keys.join() !== [...LANDMARK_KEYS].sort().join()) {
            throw new NoMediaError(`landmark entry keys ${keys.join()} != ${[...LANDMARK_KEYS].join()}`)
        }
        const n = entry.t.shape[0]
        const shapes: Array<[string, number[], number[]]> = [
            ['t', entry.t.shape, [n]],
            ['lm', entry.lm.shape, [n, LANDMARK_COUNT, 3]],
            ['mat', entry.mat.shape, [n, 4, 4]],
            ['ok', entry.ok.shape, [n]],
        ]
        for (const [name, got, want] of shapes) {
            if (got.join() !== want.join()) throw new NoMediaError(`landmark array ${name} has shape [${got}], expected [${want}]`)
        }
        if (entry.lm.dtype !== 'int16' || entry.mat.dtype !== 'float64' || entry.t.dtype !== 'float64' || entry.ok.dtype !== 'bool') {
            throw new NoMediaError('landmark arrays have the wrong dtype: lm int16, t and mat float64, ok bool')
        }
    }
}

export function serialize(file: FivTrialFile): string {
    return JSON.stringify(file)
}
