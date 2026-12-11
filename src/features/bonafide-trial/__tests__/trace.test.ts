import { describe, expect, it } from 'vitest'
import {
    LANDMARK_COUNT,
    WindowRecorder,
    decodeLandmarks,
    encodeLandmarks,
    landmarkSha256,
    measuredFps,
    quantiseCoordinate,
    type FaceFrame,
} from '../trace'

/** Frame `i` of the cross-check fixture: exactly representable in binary. */
function fixtureFace(i: number): FaceFrame {
    const landmarks = Array.from({ length: LANDMARK_COUNT }, (_, k) => ({
        x: (i * 1000 + k * 3) / 4096,
        y: (i * 1000 + k * 3 + 1) / 4096,
        z: (i * 1000 + k * 3 + 2) / 4096,
    }))
    // column-major data of the logical matrix mat[r][c] = i + r * 4 + c + 0.5
    const data: number[] = []
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) data.push(i + r * 4 + c + 0.5)
    return { landmarks, matrixColumnMajor: data }
}

function fixtureWindow() {
    const rec = new WindowRecorder()
    rec.setFrameSize(640, 480)
    rec.push(0, fixtureFace(0))
    rec.push(33.25, fixtureFace(1))
    rec.push(66.5, null)
    return rec.finish()
}

describe('landmark arrays', () => {
    it('hash like the documented numpy expression (value computed with numpy, int16 landmarks)', () => {
        const w = fixtureWindow()
        expect(w.fps).toBeCloseTo(30.075187969924812, 12)
        expect(landmarkSha256(w)).toBe('4724eab029064e18911128b2fe0697e9910930c7c935e131905f054ca1a36544')
    })

    it('store a frame without a face as a zero landmark row with ok false, and NaN matrix bytes', () => {
        const w = fixtureWindow()
        expect(Array.from(w.ok)).toEqual([1, 1, 0])
        expect(w.lm[2 * LANDMARK_COUNT * 3]).toBe(0)
        expect(Number.isNaN(w.mat[2 * 16 + 5])).toBe(true)
    })

    it('keep the matrix as the numpy 4x4 (row-major logical) from the column-major data', () => {
        const w = fixtureWindow()
        // mat[0][1] = data[1 * 4 + 0] = 0 + 0 + 1 + 0.5; mat[1][0] = data[0 * 4 + 1] = 0 + 4 + 0 + 0.5
        expect(w.mat[0 * 4 + 1]).toBe(1.5)
        expect(w.mat[1 * 4 + 0]).toBe(4.5)
        expect(w.mat[3 * 4 + 3]).toBe(15.5)
    })

    it('quantise landmarks to int16 in 1e-4 units, clamped, and keep time at float64', () => {
        const rec = new WindowRecorder()
        const landmarks = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0.123456789, y: 5, z: -5 }))
        rec.push(12.3456789, { landmarks, matrixColumnMajor: null })
        const w = rec.finish()
        expect(w.lm[0]).toBe(1235)
        expect(w.lm[1]).toBe(20000)
        expect(w.lm[2]).toBe(-20000)
        expect(w.t[0]).toBe(12.3456789)
        expect(w.ok[0]).toBe(1)
    })

    it('maps a value that is not a number to 0 and rounds half up, as the web trace does', () => {
        expect(quantiseCoordinate(Number.NaN)).toBe(0)
        expect(quantiseCoordinate(0.5)).toBe(5000)
        expect(quantiseCoordinate(0.03125)).toBe(313)
    })

    it('counts the frames the camera timed itself', () => {
        const rec = new WindowRecorder()
        const face = fixtureFace(0)
        rec.push(0, face, true)
        rec.push(33, face, false)
        rec.push(66, null, true)
        expect(rec.finish().cameraFrames).toBe(2)
    })

    it('round-trip through the wire form, with lm as int16', () => {
        const w = fixtureWindow()
        const enc = encodeLandmarks(w)
        expect(Object.keys(enc).sort()).toEqual(['fps', 'height', 'lm', 'mat', 'ok', 't', 'width'])
        expect(enc.lm.dtype).toBe('int16')
        expect(enc.lm.shape).toEqual([3, 478, 3])
        expect(enc.mat.shape).toEqual([3, 4, 4])
        expect(enc.t.b64).toBe('AAAAAAAAAAAAAAAAAKBAQAAAAAAAoFBA')
        const back = decodeLandmarks(enc)
        expect(landmarkSha256(back)).toBe(landmarkSha256(w))
        expect(back.width).toBe(640)
    })

    it('grow past the first buffer without losing frames', () => {
        const rec = new WindowRecorder()
        const face = fixtureFace(0)
        for (let i = 0; i < 400; i++) rec.push(i * 10, i % 7 === 0 ? null : face)
        const w = rec.finish()
        expect(w.n).toBe(400)
        expect(rec.faceFrames).toBe(400 - Math.ceil(400 / 7))
        expect(w.t[399]).toBe(3990)
    })

    it('measure fps like the bench', () => {
        expect(measuredFps([0, 100])).toBe(10)
        expect(measuredFps([5])).toBe(0)
        expect(measuredFps([5, 5])).toBe(0)
    })
})
