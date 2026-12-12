/**
 * The web client's own decision for one attempt: the engine's `BiometricPuzzle`
 * pinned to one challenge, fed one frame at a time with the capture time as its
 * clock. It is the same call `FacePuzzle` makes (`checkChallenge(landmarks, yaw,
 * pitch)`), minus the server round trip and the return tail. The engine is not
 * copied or changed; the page composes it.
 */
import { BiometricPuzzle } from '@/lib/biometric-engine/core/BiometricPuzzle'
import type { IFaceMetricsCalculator } from '@/lib/biometric-engine/interfaces'
import type { ChallengeType, NormalizedLandmark } from '@/lib/biometric-engine/types'

/** The part of the engine the judge uses (lets a test substitute a stub). */
export interface PuzzleLike {
    registerAllDefaults(): void
    start(types: ChallengeType[], count: number): void
    checkChallenge(
        landmarks: NormalizedLandmark[],
        yaw: number,
        pitch: number,
    ): { completed?: boolean; detected: boolean; progress: number }
}

export type PuzzleFactory = (metrics: IFaceMetricsCalculator, clock: () => number) => PuzzleLike

const engineFactory: PuzzleFactory = (metrics, clock) => new BiometricPuzzle(metrics, 1, clock)

export class ClientJudge {
    private readonly puzzle: PuzzleLike
    private clockMs = 0
    private completedAt: number | null = null
    private lastProgress = 0

    constructor(
        metrics: IFaceMetricsCalculator,
        private readonly challenge: ChallengeType,
        factory: PuzzleFactory = engineFactory,
    ) {
        this.puzzle = factory(metrics, () => this.clockMs)
        this.puzzle.registerAllDefaults()
        this.puzzle.start([challenge], 1)
    }

    /** True once the engine has completed the challenge in this window. */
    get completed(): boolean {
        return this.completedAt !== null
    }

    /** Time of the completion, ms from the window's first frame. */
    get completedAtMs(): number | null {
        return this.completedAt
    }

    /** Engine progress of the last frame, 0 to 100 (for the participant's ring). */
    get progress(): number {
        return this.completed ? 100 : this.lastProgress
    }

    /** Feed one tracked-face frame; the engine stops being asked after its first completion. */
    feed(tMs: number, landmarks: NormalizedLandmark[], yaw: number, pitch: number): void {
        if (this.completedAt !== null) return
        this.clockMs = tMs
        const r = this.puzzle.checkChallenge(landmarks, yaw, pitch)
        this.lastProgress = r.progress
        if (r.completed) this.completedAt = tMs
    }

    get target(): ChallengeType {
        return this.challenge
    }
}
