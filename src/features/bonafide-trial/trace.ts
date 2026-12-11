/**
 * The landmark arrays of one attempt, in the form the trial file keeps them.
 *
 * The bench's `store.py` keeps, per attempt, exactly seven arrays (`LANDMARK_KEYS`):
 * `t` (float64 ms from the first frame), `lm` (n x 478 x 3), `mat` (float64, n x 4 x 4,
 * the facial transformation matrix), `ok` (bool, a face was tracked), `fps` (float64),
 * `width` and `height` (int64). This module builds the same seven from the browser's
 * FaceLandmarker output. Two choices keep the file small (format `fivtrial/2`, see
 * `docs/BONAFIDE_TRIAL.md`): `lm` is int16 in units of 1e-4 of a normalised image
 * coordinate where the bench keeps float32, and a frame without a face is a row of zeros
 * in `lm` with `ok` 0, since an int16 array cannot hold NaN. The matrix keeps NaN for such
 * a frame, as the bench does.
 *
 * Nothing here can hold a picture: the recorder accepts landmark numbers and a time, never
 * a video frame, and `trace.ts` imports no canvas or image API (`noPixels.test.ts` enforces
 * it for the whole feature).
 */
import { LANDMARK_ABS_MAX, LANDMARK_SCALE } from './protocol'
import { sha256Hex } from './sha256'

export const LANDMARK_COUNT = 478
const LM_STRIDE = LANDMARK_COUNT * 3
const MAT_STRIDE = 16

/** The arrays of one attempt, ready to be hashed and encoded. */
export interface LandmarkWindow {
    n: number
    t: Float64Array
    /** int16 landmarks in units of 1e-4 (see the module comment). */
    lm: Int16Array
    mat: Float64Array
    ok: Uint8Array
    fps: number
    width: number
    height: number
    /** Frames whose time is the camera's own capture clock (requestVideoFrameCallback). */
    cameraFrames: number
}

/** One tracked face as the engine's detector returns it. */
export interface FaceFrame {
    /** 478 normalised landmarks. */
    landmarks: ReadonlyArray<{ x: number; y: number; z?: number }>
    /** MediaPipe's 4x4 facial transformation matrix, 16 numbers, column-major, or null. */
    matrixColumnMajor: ArrayLike<number> | null
}

/** `(n - 1) * 1000 / (t[n-1] - t[0])`, the bench's `measured_fps`. */
export function measuredFps(t: ArrayLike<number>, n: number = t.length): number {
    if (n < 2) return 0
    const span = t[n - 1] - t[0]
    return span > 0 ? ((n - 1) * 1000) / span : 0
}

/**
 * One coordinate as int16 in 1e-4 units, clamped, as the web trace's `q()`; a value that is
 * not a number is 0. Rounds half up (Math.round). A converter that recomputes int16 from
 * floats must use floor(x * 1e4 + 0.5), not numpy's round-half-to-even.
 */
export function quantiseCoordinate(v: number): number {
    if (!Number.isFinite(v)) return 0
    const n = Math.round(v * LANDMARK_SCALE)
    return Math.max(-LANDMARK_ABS_MAX, Math.min(LANDMARK_ABS_MAX, n))
}

export class WindowRecorder {
    private capacity = 160
    private n = 0
    private cameraCount = 0
    private t = new Float64Array(this.capacity)
    private lm = new Int16Array(this.capacity * LM_STRIDE)
    private mat = new Float64Array(this.capacity * MAT_STRIDE)
    private ok = new Uint8Array(this.capacity)
    private width = 0
    private height = 0

    get length(): number {
        return this.n
    }

    get faceFrames(): number {
        let c = 0
        for (let i = 0; i < this.n; i++) c += this.ok[i]
        return c
    }

    setFrameSize(width: number, height: number): void {
        if (width > 0 && height > 0) {
            this.width = Math.round(width)
            this.height = Math.round(height)
        }
    }

    private grow(): void {
        const cap = this.capacity * 2
        const t = new Float64Array(cap)
        t.set(this.t)
        const lm = new Int16Array(cap * LM_STRIDE)
        lm.set(this.lm)
        const mat = new Float64Array(cap * MAT_STRIDE)
        mat.set(this.mat)
        const ok = new Uint8Array(cap)
        ok.set(this.ok)
        this.t = t
        this.lm = lm
        this.mat = mat
        this.ok = ok
        this.capacity = cap
    }

    /**
     * Record one processed frame at capture time `tMs` (ms from the window's first frame).
     * `capturedByCamera` marks a time taken from the camera's own clock.
     */
    push(tMs: number, face: FaceFrame | null, capturedByCamera = false): void {
        if (this.n >= this.capacity) this.grow()
        const i = this.n
        this.t[i] = tMs
        if (capturedByCamera) this.cameraCount += 1
        const lmBase = i * LM_STRIDE
        const matBase = i * MAT_STRIDE
        if (face && face.landmarks.length >= LANDMARK_COUNT) {
            for (let k = 0; k < LANDMARK_COUNT; k++) {
                const p = face.landmarks[k]
                this.lm[lmBase + k * 3] = quantiseCoordinate(p.x)
                this.lm[lmBase + k * 3 + 1] = quantiseCoordinate(p.y)
                this.lm[lmBase + k * 3 + 2] = quantiseCoordinate(p.z ?? 0)
            }
            const m = face.matrixColumnMajor
            for (let r = 0; r < 4; r++) {
                for (let c = 0; c < 4; c++) {
                    // logical[r][c] = data[c * 4 + r]; stored row-major like numpy's reshape(4, 4)
                    this.mat[matBase + r * 4 + c] = m && m.length >= 16 ? m[c * 4 + r] : NaN
                }
            }
            this.ok[i] = 1
        } else {
            this.lm.fill(0, lmBase, lmBase + LM_STRIDE)
            this.mat.fill(NaN, matBase, matBase + MAT_STRIDE)
            this.ok[i] = 0
        }
        this.n += 1
    }

    /** The arrays, trimmed to the frames pushed. A copy: the recorder can be reused. */
    finish(): LandmarkWindow {
        const n = this.n
        const t = this.t.slice(0, n)
        return {
            n,
            t,
            lm: this.lm.slice(0, n * LM_STRIDE),
            mat: this.mat.slice(0, n * MAT_STRIDE),
            ok: this.ok.slice(0, n),
            fps: measuredFps(t, n),
            width: this.width,
            height: this.height,
            cameraFrames: this.cameraCount,
        }
    }
}

// ---------------------------------------------------------------------------
// Hash and wire encoding
// ---------------------------------------------------------------------------

function littleEndianBytes(view: ArrayBufferView): Uint8Array {
    // Every browser the app targets is little-endian; the check keeps a
    // big-endian host from writing a file the converter would misread.
    if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
        throw new Error('big-endian hosts are not supported by the trial file format')
    }
    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
}

function scalarBytes(fps: number, width: number, height: number): Uint8Array {
    const buf = new ArrayBuffer(24)
    const dv = new DataView(buf)
    dv.setFloat64(0, fps, true)
    dv.setBigInt64(8, BigInt(width), true)
    dv.setBigInt64(16, BigInt(height), true)
    return new Uint8Array(buf)
}

/**
 * SHA-256 of an attempt's stored landmark data: the little-endian bytes of `t` (f8),
 * `lm` (i2, the int16 values as stored), `mat` (f8), `ok` (u1), then `fps` (f8), `width`
 * (i8) and `height` (i8), in that order. In numpy:
 * `sha256(t.astype('<f8').tobytes() + lm.astype('<i2').tobytes() + mat.astype('<f8').tobytes()
 *         + ok.astype('u1').tobytes() + struct.pack('<dqq', fps, width, height))`.
 * It covers the bytes exactly as the file stores them. The bench's `store.py` hashes the
 * whole `.npz` file instead, so the two values differ by design.
 */
export function landmarkSha256(w: LandmarkWindow): string {
    const parts = [
        littleEndianBytes(w.t),
        littleEndianBytes(w.lm),
        littleEndianBytes(w.mat),
        littleEndianBytes(w.ok),
        scalarBytes(w.fps, w.width, w.height),
    ]
    const total = parts.reduce((s, p) => s + p.length, 0)
    const all = new Uint8Array(total)
    let off = 0
    for (const p of parts) {
        all.set(p, off)
        off += p.length
    }
    return sha256Hex(all)
}

export interface EncodedArray {
    dtype: 'float64' | 'int16' | 'bool'
    shape: number[]
    /** Base64 of the little-endian raw bytes, C order. */
    b64: string
}

export function base64Of(bytes: Uint8Array): string {
    const CHUNK = 0x8000
    let bin = ''
    for (let i = 0; i < bytes.length; i += CHUNK) {
        bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
    }
    return btoa(bin)
}

/** The wire form of one attempt: the seven archive arrays of `LANDMARK_KEYS`. */
export interface EncodedLandmarks {
    t: EncodedArray
    lm: EncodedArray
    mat: EncodedArray
    ok: EncodedArray
    fps: number
    width: number
    height: number
}

export function encodeLandmarks(w: LandmarkWindow): EncodedLandmarks {
    return {
        t: { dtype: 'float64', shape: [w.n], b64: base64Of(littleEndianBytes(w.t)) },
        lm: { dtype: 'int16', shape: [w.n, LANDMARK_COUNT, 3], b64: base64Of(littleEndianBytes(w.lm)) },
        mat: { dtype: 'float64', shape: [w.n, 4, 4], b64: base64Of(littleEndianBytes(w.mat)) },
        ok: { dtype: 'bool', shape: [w.n], b64: base64Of(littleEndianBytes(w.ok)) },
        fps: w.fps,
        width: w.width,
        height: w.height,
    }
}

/** Inverse of {@link encodeLandmarks}, used by the tests and by anything that reads a file back. */
export function decodeLandmarks(e: EncodedLandmarks): LandmarkWindow {
    const bytes = (a: EncodedArray): Uint8Array => {
        const bin = atob(a.b64)
        const out = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
        return out
    }
    const f64 = (a: EncodedArray) => new Float64Array(bytes(a).buffer)
    return {
        n: e.t.shape[0],
        t: f64(e.t),
        lm: new Int16Array(bytes(e.lm).buffer),
        mat: f64(e.mat),
        ok: bytes(e.ok),
        fps: e.fps,
        width: e.width,
        height: e.height,
        // The wire form does not carry the camera count; the session block is built from the recorded windows.
        cameraFrames: 0,
    }
}
