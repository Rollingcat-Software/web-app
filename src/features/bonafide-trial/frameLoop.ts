/**
 * One detection loop over the live camera video, shared by the framing check
 * and the capture windows.
 *
 * It asks the engine's `FaceDetector` for the landmarks of each new video frame
 * and estimates the head pose with the engine's `HeadPoseEstimator`: the two
 * calls `FrameProcessor` makes, without its quality and passive-liveness steps,
 * which crop the frame into a canvas and read pixels back. This loop therefore
 * never touches pixel data: the only thing that leaves the video element is the
 * landmark numbers.
 *
 * Frames are taken from `requestVideoFrameCallback` when the browser has it
 * (one callback per decoded camera frame, with the capture time), otherwise
 * from `requestAnimationFrame` skipping a repeated `currentTime`.
 */
import type { IFaceDetector, IHeadPoseEstimator } from '@/lib/biometric-engine/interfaces'
import type { FaceDetection, HeadPose } from '@/lib/biometric-engine/types'

export interface LoopFrame {
    /** Capture time (ms, `performance.now()` clock): the frame's own, else the callback's. */
    tCapture: number
    /** True when `tCapture` is the camera's capture time, false when it is the callback time. */
    capturedByCamera: boolean
    face: FaceDetection | null
    pose: HeadPose | null
    width: number
    height: number
    /** Time the detector and the pose estimate took, ms. */
    processMs: number
}

type Listener = (frame: LoopFrame) => void

interface VideoFrameMeta {
    captureTime?: number
    expectedDisplayTime?: number
}

type RvfcVideo = HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: (now: number, meta: VideoFrameMeta) => void) => number
    cancelVideoFrameCallback?: (handle: number) => void
}

export class FrameLoop {
    private listeners = new Set<Listener>()
    private running = false
    private handle = 0
    private lastMediaTime = -1

    constructor(
        private readonly video: HTMLVideoElement,
        private readonly detector: IFaceDetector,
        private readonly poseEstimator: IHeadPoseEstimator,
    ) {}

    subscribe(fn: Listener): () => void {
        this.listeners.add(fn)
        return () => this.listeners.delete(fn)
    }

    start(): void {
        if (this.running) return
        this.running = true
        this.schedule()
    }

    stop(): void {
        this.running = false
        const v = this.video as RvfcVideo
        if (this.handle) {
            if (v.cancelVideoFrameCallback && this.usesRvfc) v.cancelVideoFrameCallback(this.handle)
            else cancelAnimationFrame(this.handle)
        }
        this.handle = 0
    }

    private get usesRvfc(): boolean {
        return typeof (this.video as RvfcVideo).requestVideoFrameCallback === 'function'
    }

    private schedule(): void {
        if (!this.running) return
        const v = this.video as RvfcVideo
        if (v.requestVideoFrameCallback) {
            this.handle = v.requestVideoFrameCallback((now, meta) => {
                this.step(typeof meta.captureTime === 'number' ? meta.captureTime : now, typeof meta.captureTime === 'number')
                this.schedule()
            })
        } else {
            this.handle = requestAnimationFrame((now) => {
                if (this.video.currentTime !== this.lastMediaTime) {
                    this.lastMediaTime = this.video.currentTime
                    this.step(now, false)
                }
                this.schedule()
            })
        }
    }

    private step(tCapture: number, capturedByCamera: boolean): void {
        const video = this.video
        if (video.readyState < 2 || !video.videoWidth) return
        const started = performance.now()
        let face: FaceDetection | null = null
        let pose: HeadPose | null = null
        try {
            const found = this.detector.detect(video, started)
            face = found.length ? found.reduce((a, b) => (b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height ? b : a)) : null
            if (face) {
                pose = this.poseEstimator.estimate(
                    face.pixelLandmarks,
                    { width: video.videoWidth, height: video.videoHeight },
                    face.transformationMatrix,
                )
            }
        } catch {
            // A failed detection is a frame without a face, as in FacePuzzle's loop.
            face = null
            pose = null
        }
        const frame: LoopFrame = {
            tCapture,
            capturedByCamera,
            face,
            pose,
            width: video.videoWidth,
            height: video.videoHeight,
            processMs: performance.now() - started,
        }
        for (const fn of this.listeners) fn(frame)
    }
}
