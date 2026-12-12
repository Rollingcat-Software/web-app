import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FaceMetricsCalculator } from '@/lib/biometric-engine/core/FaceMetricsCalculator'
import { ChallengeType } from '@/lib/biometric-engine/types'
import type { FaceDetection, HeadPose } from '@/lib/biometric-engine/types'
import { ClientJudge, type PuzzleFactory } from '../judge'
import type { FrameLoop, LoopFrame } from '../frameLoop'
import { LANDMARK_COUNT } from '../trace'
import { captureWindow } from '../windowCapture'

/** A loop double that the test drives by hand. */
class FakeLoop {
    listeners = new Set<(f: LoopFrame) => void>()
    subscribe(fn: (f: LoopFrame) => void) {
        this.listeners.add(fn)
        return () => this.listeners.delete(fn)
    }
    emit(f: LoopFrame) {
        for (const fn of [...this.listeners]) fn(f)
    }
}

const face = {
    landmarks478: Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0.5, y: 0.5, z: 0 })),
    transformationMatrix: Array.from({ length: 16 }, (_, i) => i),
    boundingBox: { x: 0, y: 0, width: 100, height: 100 },
} as unknown as FaceDetection
const pose: HeadPose = { yaw: 0, pitch: 0, roll: 0 }
const frame = (t: number, withFace = true): LoopFrame => ({
    tCapture: t,
    capturedByCamera: true,
    face: withFace ? face : null,
    pose: withFace ? pose : null,
    width: 640,
    height: 480,
    processMs: 5,
})

/** A puzzle double that completes at the first frame whose clock reaches `at`. */
function completesAt(at: number): PuzzleFactory {
    return (_m, clock) => ({
        registerAllDefaults: () => undefined,
        start: () => undefined,
        checkChallenge: () => ({ detected: clock() >= at, progress: 0, completed: clock() >= at }),
    })
}

const metrics = new FaceMetricsCalculator()

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('capture window', () => {
    it('keeps the frames of the first 4.0 s, drops the stale one before it and the one after', async () => {
        const loop = new FakeLoop()
        const h = captureWindow({ loop: loop as unknown as FrameLoop, metrics, challenge: ChallengeType.SMILE, startedAt: 1000, puzzleFactory: completesAt(2000) })
        loop.emit(frame(990)) // buffered during the countdown: skipped
        for (let t = 1010; t <= 1010 + 4000; t += 40) loop.emit(frame(t)) // 101 frames, the last at exactly 4000 ms
        loop.emit(frame(1010 + 4040)) // after the window: closes it
        const o = await h.outcome
        expect(o.kind).toBe('submitted')
        if (o.kind !== 'submitted') return
        expect(o.window.n).toBe(101)
        expect(o.window.t[0]).toBe(0)
        expect(o.window.t[100]).toBe(4000)
        expect(o.result).toMatchObject({ completed: true, frames: 101, faceFrames: 101, width: 640, height: 480 })
        expect(o.result.tCompleteMs).toBe(2000)
        expect(o.result.landmarksSha256).toMatch(/^[0-9a-f]{64}$/)
    })

    it('is a rejection, not a void, when the face is absent for the whole window', async () => {
        const loop = new FakeLoop()
        const h = captureWindow({ loop: loop as unknown as FrameLoop, metrics, challenge: ChallengeType.BLINK, startedAt: 0, puzzleFactory: completesAt(Infinity) })
        for (let t = 0; t <= 4000; t += 40) loop.emit(frame(t, false))
        loop.emit(frame(4100, false))
        const o = await h.outcome
        expect(o.kind).toBe('submitted')
        if (o.kind === 'submitted') expect(o.result).toMatchObject({ completed: false, tCompleteMs: null, faceFrames: 0 })
    })

    it('voids at once on request and ignores later frames', async () => {
        const loop = new FakeLoop()
        const h = captureWindow({ loop: loop as unknown as FrameLoop, metrics, challenge: ChallengeType.NOD, startedAt: 0 })
        loop.emit(frame(0))
        h.void('operator_void')
        loop.emit(frame(40))
        expect(await h.outcome).toEqual({ kind: 'void', why: 'operator_void' })
        expect(loop.listeners.size).toBe(0)
    })

    it('treats a window with too few frames (a frozen camera) as a camera failure', async () => {
        const loop = new FakeLoop()
        const h = captureWindow({ loop: loop as unknown as FrameLoop, metrics, challenge: ChallengeType.NOD, startedAt: 0 })
        loop.emit(frame(0))
        loop.emit(frame(40))
        await vi.advanceTimersByTimeAsync(6000)
        expect(await h.outcome).toEqual({ kind: 'void', why: 'camera_read' })
    })

    it('voids when the tab is hidden during the window', async () => {
        const loop = new FakeLoop()
        const h = captureWindow({ loop: loop as unknown as FrameLoop, metrics, challenge: ChallengeType.NOD, startedAt: 0 })
        const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
        document.dispatchEvent(new Event('visibilitychange'))
        spy.mockRestore()
        expect(await h.outcome).toEqual({ kind: 'void', why: 'tab_hidden' })
    })

    it('can be cancelled when the page leaves', async () => {
        const loop = new FakeLoop()
        const h = captureWindow({ loop: loop as unknown as FrameLoop, metrics, challenge: ChallengeType.NOD, startedAt: 0 })
        h.cancel()
        expect(await h.outcome).toEqual({ kind: 'cancelled' })
    })
})

describe('client judge', () => {
    it('drives the real engine puzzle with the capture time as its clock and stops asking after a completion', () => {
        const calls: number[] = []
        const factory: PuzzleFactory = (_m, clock) => ({
            registerAllDefaults: () => undefined,
            start: () => undefined,
            checkChallenge: () => {
                calls.push(clock())
                return { detected: true, progress: 50, completed: clock() >= 120 }
            },
        })
        const j = new ClientJudge(metrics, ChallengeType.SMILE, factory)
        const lm = face.landmarks478
        j.feed(0, lm, 0, 0)
        j.feed(80, lm, 0, 0)
        expect(j.completed).toBe(false)
        j.feed(120, lm, 0, 0)
        j.feed(160, lm, 0, 0)
        expect(j.completedAtMs).toBe(120)
        expect(calls).toEqual([0, 80, 120])
    })

    it('uses the real engine: a still neutral face never completes a blink', () => {
        const j = new ClientJudge(metrics, ChallengeType.BLINK)
        for (let t = 0; t <= 4000; t += 40) j.feed(t, face.landmarks478, 0, 0)
        expect(j.completed).toBe(false)
    })
})
