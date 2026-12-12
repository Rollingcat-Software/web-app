/**
 * One attempt's capture window: the 4.0 s after the countdown.
 *
 * It subscribes to the shared {@link FrameLoop}, records every processed frame
 * of the window into a {@link WindowRecorder} (landmark numbers only), and feeds
 * the engine judge. The window ends 4.0 s after its first frame (a frame later
 * than that is dropped, as the bench tool drops it), or at once on a void. If
 * the loop stops delivering frames (a frozen camera, a hidden tab), a watchdog
 * ends it and the caller treats too few frames as a camera failure.
 */
import type { IFaceMetricsCalculator } from '@/lib/biometric-engine/interfaces'
import type { ChallengeType } from '@/lib/biometric-engine/types'
import type { CaptureResult } from './attemptMachine'
import { ClientJudge, type PuzzleFactory } from './judge'
import type { FrameLoop, LoopFrame } from './frameLoop'
import { MIN_WINDOW_FRAMES, WINDOW_MS } from './protocol'
import { WindowRecorder, landmarkSha256, type LandmarkWindow } from './trace'

export type WindowOutcome =
    | { kind: 'submitted'; result: CaptureResult; window: LandmarkWindow }
    | { kind: 'void'; why: string }
    | { kind: 'cancelled' }

export interface WindowHandle {
    outcome: Promise<WindowOutcome>
    /** The participant voided the attempt (technical reason). */
    void(why: string): void
    /** The page is leaving; resolve without a result. */
    cancel(): void
}

export interface WindowOptions {
    loop: FrameLoop
    metrics: IFaceMetricsCalculator
    challenge: ChallengeType
    /** 0..1 of the window, for the participant's ring and the progress of the engine. */
    onTick?: (fraction: number, faceVisible: boolean) => void
    /** Reads the clock; injectable for tests. */
    now?: () => number
    /** Frames captured before this time are stale buffer and are skipped. */
    startedAt?: number
    /** Substitute for the engine's puzzle (tests). */
    puzzleFactory?: PuzzleFactory
}

export function captureWindow(opts: WindowOptions): WindowHandle {
    const now = opts.now ?? (() => performance.now())
    const startedAt = opts.startedAt ?? now()
    const recorder = new WindowRecorder()
    const judge = new ClientJudge(opts.metrics, opts.challenge, opts.puzzleFactory)
    let t0: number | null = null
    let processing = 0
    let done = false
    let resolve!: (o: WindowOutcome) => void
    const outcome = new Promise<WindowOutcome>((r) => {
        resolve = r
    })

    const cleanups: Array<() => void> = []
    const settle = (o: WindowOutcome) => {
        if (done) return
        done = true
        for (const c of cleanups) c()
        resolve(o)
    }

    const finish = () => {
        const frames = recorder.length
        if (frames < MIN_WINDOW_FRAMES) {
            settle({ kind: 'void', why: 'camera_read' })
            return
        }
        const window = recorder.finish()
        settle({
            kind: 'submitted',
            window,
            result: {
                completed: judge.completed,
                tCompleteMs: judge.completedAtMs,
                frames: window.n,
                faceFrames: recorder.faceFrames,
                fps: window.fps,
                width: window.width,
                height: window.height,
                landmarksSha256: landmarkSha256(window),
                processingMs: processing,
            },
        })
    }

    const onFrame = (f: LoopFrame) => {
        if (done || f.tCapture < startedAt) return
        if (t0 === null) {
            t0 = f.tCapture
            recorder.setFrameSize(f.width, f.height)
        }
        const t = f.tCapture - t0
        if (t > WINDOW_MS) {
            finish()
            return
        }
        recorder.push(
            t,
            f.face ? { landmarks: f.face.landmarks478, matrixColumnMajor: f.face.transformationMatrix } : null,
            f.capturedByCamera,
        )
        processing += f.processMs
        if (f.face && f.pose) judge.feed(t, f.face.landmarks478, f.pose.yaw, f.pose.pitch)
        opts.onTick?.(Math.min(1, t / WINDOW_MS), Boolean(f.face))
    }
    cleanups.push(opts.loop.subscribe(onFrame))

    const watchdog = setTimeout(finish, WINDOW_MS + 1_500)
    cleanups.push(() => clearTimeout(watchdog))

    // A hidden tab stops the camera callbacks and the timers: the window is not a valid capture.
    const onVisibility = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            settle({ kind: 'void', why: 'tab_hidden' })
        }
    }
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility)
        cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility))
    }

    return {
        outcome,
        void: (why: string) => settle({ kind: 'void', why }),
        cancel: () => settle({ kind: 'cancelled' }),
    }
}
