/**
 * Constants of the authors' bona fide session (Paper B).
 *
 * One definition of the protocol numbers for the browser tool. They mirror the
 * bench's `bonafide/capture.py` and `bonafide/schedule.py` in `fivucsas-papers`
 * (`paper-B-puzzle-pad/bench/bonafide/PROTOCOL.md`); the schedule test pins the
 * values that decide the challenge order against the Python itself.
 */
import { MEDIAPIPE_FACE_MODEL_URL, MEDIAPIPE_VISION_BUNDLE_URL, MEDIAPIPE_WASM_URL } from '@/config/cdn'

export const FILE_SCHEMA = 'fivtrial/2'
export const SESSION_SCHEMA = 'fivtrial-session/1'
export const ATTEMPT_SCHEMA = 'fivtrial-attempt/1'
export const SCHEDULE_SCHEMA = 'bonafide-schedule/1'
export const TOOL_VERSION = 'fivtrial-web/1'

/**
 * Version of the consent text the participant ticks (`bonafideTrial.consent.*` in
 * the i18n catalogue). It is recorded in the session file; bump it when the wording changes.
 */
export const CONSENT_VERSION = 'fivtrial-consent/2'

/** The three consent paragraphs; `code` and `hosts` are filled in when they are shown. */
export const CONSENT_KEYS = ['bonafideTrial.consent.p1', 'bonafideTrial.consent.p2', 'bonafideTrial.consent.p3'] as const

/** The hosts the face model and its runtime come from: the same URLs the engine loads. */
export const CONSENT_HOSTS: readonly string[] = [
    ...new Set([MEDIAPIPE_VISION_BUNDLE_URL, MEDIAPIPE_WASM_URL, MEDIAPIPE_FACE_MODEL_URL].map((u) => new URL(u).hostname)),
]

/**
 * Landmarks are stored as int16 in units of 1e-4 of a normalised image coordinate,
 * clamped to +-LANDMARK_ABS_MAX (+-2.0). These are the web trace's units
 * (`biometric-puzzles/puzzleTrace.ts`, COORD_SCALE and COORD_ABS_MAX).
 */
export const LANDMARK_SCALE = 1e4
export const LANDMARK_ABS_MAX = 20_000

/** Seconds are the protocol's unit; the browser works in milliseconds. */
export const COUNTDOWN_MS = 3_000
export const WINDOW_MS = 4_000
/** Pause the participant may use between rounds; the page waits for a press. */
export const ROUND_BREAK_HINT_S = 20
/** How long the tick or cross stays before the next countdown. */
export const VERDICT_MS = 1_100

export const DEFAULT_SEED = 20261209
export const DEFAULT_ROUNDS = 4

/** Pseudonymous participant codes only; a name never enters the tool. */
export const PARTICIPANT_RE = /^P[1-9][0-9]?$/

/**
 * A window with fewer processed frames than this is a camera failure, not a
 * rejection (a frozen camera or a hidden tab): the attempt is excluded and its
 * challenge appended, as the bench tool does for a read failure.
 */
export const MIN_WINDOW_FRAMES = 12

/** Camera constraints of the web client's face puzzle (`FacePuzzle.tsx`). */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
    video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 },
    },
}

/**
 * The FaceLandmarker options of the web client (`FaceDetector.ts`), recorded in
 * the session file. The bench tool runs the same options (`bx7/landmarks.py`).
 */
export const LANDMARKER_OPTIONS = {
    num_faces: 1,
    min_face_detection_confidence: 0.5,
    min_face_presence_confidence: 0.5,
    min_tracking_confidence: 0.5,
    output_face_blendshapes: false,
    output_facial_transformation_matrixes: true,
} as const

/**
 * The attack battery's contract hash (`bx7.challenges.contract_hash()`), copied
 * from the Python so the converter can refuse a file made for another contract.
 */
export const ATTACK_CONTRACT_SHA256 = '6215ba1ce52d461ced3c16c15a1bfcf1cba97e6ba62e0ec66a219d64439ac956'
