/**
 * Constants of the authors' bona fide session (Paper B).
 *
 * One definition of the protocol numbers for the browser tool. They mirror the
 * bench's `bonafide/capture.py` and `bonafide/schedule.py` in `fivucsas-papers`
 * (`paper-B-puzzle-pad/bench/bonafide/PROTOCOL.md`); the schedule test pins the
 * values that decide the challenge order against the Python itself.
 */

export const FILE_SCHEMA = 'fivtrial/1'
export const SESSION_SCHEMA = 'fivtrial-session/1'
export const ATTEMPT_SCHEMA = 'fivtrial-attempt/1'
export const SCHEDULE_SCHEMA = 'bonafide-schedule/1'
export const TOOL_VERSION = 'fivtrial-web/1'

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

/**
 * The self-consent text of `TALIMAT_TR.md`, the only wording the participant
 * confirms. The name field of the paper form is replaced by the pseudonymous
 * code, the closing paragraph names the one file the page produces. The text
 * is hashed into the session file, so a changed wording is visible.
 */
export function consentText(code: string): string[] {
    return [
        `Ben, ${code} kodlu yazar, 8 Aralık 2026 tarihli yazarlar arası bona fide oturum protokolünü okudum. ` +
            'Kendi bilgisayarımdaki kameranın önünde Puzzle yüz hareketlerini yapacağımı; görüntümün ' +
            'yalnızca bellekte işlenip hiçbir video, fotoğraf ya da kare kaydedilmeyeceğini; yalnızca ' +
            'takma ad kodumun, deneme sırasının, istenen hareketin, geçti/kaldı sonucunun ve ret ' +
            'nedeninin, sürelerin, yüz landmark dizilerimin ve pasif dedektör skorlarının ' +
            'kaydedileceğini; landmark dizilerimin denetimli yerel arşivde saklanıp depoya, Zenodo\'ya ' +
            'veya kamuya verilmeyeceğini; makalede yalnızca toplu sayıların yazarlarla yapılmış ' +
            'betimleyici bir deneme olarak raporlanacağını biliyor ve buna onam veriyorum. Bu verilerin ' +
            'makalenin ilk yayınından 24 ay sonra ve her durumda en geç 31 Aralık 2028\'de (hangisi ' +
            'önceyse) silineceğini, arşivin yılda bir gözden geçirileceğini ve çekilirsem bana ait tüm ' +
            'kayıtların hemen silineceğini biliyorum.',
        'Bu sayfa hiçbir şeyi sunucuya göndermez; oturum sonunda inen tek dosyayı yalnızca oturum ' +
            'sorumlusuna ileteceğim. Bu oturumda pasif dedektör skorları üretilmez.',
    ]
}
