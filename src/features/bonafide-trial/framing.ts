/**
 * The framing check before a session: is a face in view, at a sensible size and
 * roughly centred? It reads the face box the detector already computed from the
 * landmarks (`FaceDetection.boundingBox`, in video pixels); no pixel is looked
 * at, so lighting is left to the participant's own judgement (the page shows an
 * icon, the session file records the declared lighting).
 */
export type Framing = 'loading' | 'noFace' | 'tooFar' | 'tooClose' | 'offCenter' | 'good'

export interface FaceBox {
    x: number
    y: number
    width: number
    height: number
}

/** Face width as a fraction of the frame width. */
export const FACE_WIDTH_MIN = 0.22
export const FACE_WIDTH_MAX = 0.62
/** Allowed distance of the face centre from the frame centre, fraction of the frame. */
export const CENTER_TOLERANCE_X = 0.16
export const CENTER_TOLERANCE_Y = 0.2

export function framingOf(box: FaceBox | null, frameWidth: number, frameHeight: number): Framing {
    if (!box || frameWidth <= 0 || frameHeight <= 0) return 'noFace'
    const widthFraction = box.width / frameWidth
    if (widthFraction < FACE_WIDTH_MIN) return 'tooFar'
    if (widthFraction > FACE_WIDTH_MAX) return 'tooClose'
    const cx = (box.x + box.width / 2) / frameWidth
    const cy = (box.y + box.height / 2) / frameHeight
    if (Math.abs(cx - 0.5) > CENTER_TOLERANCE_X || Math.abs(cy - 0.5) > CENTER_TOLERANCE_Y) return 'offCenter'
    return 'good'
}
