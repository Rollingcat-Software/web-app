/**
 * The participant's camera: one `getUserMedia` stream with the constraints of
 * the web client's face puzzle. The stream feeds a `<video>` element and the
 * detection loop; nothing records it.
 */
import { CAMERA_CONSTRAINTS } from './protocol'
import type { CameraFacts } from './sessionFile'

export interface OpenCamera {
    stream: MediaStream
    facts: CameraFacts
}

export class CameraError extends Error {
    constructor(readonly reason: 'denied' | 'unavailable') {
        super(reason)
    }
}

export async function openCamera(media: MediaDevices = navigator.mediaDevices): Promise<OpenCamera> {
    if (!media?.getUserMedia) throw new CameraError('unavailable')
    let stream: MediaStream
    try {
        stream = await media.getUserMedia(CAMERA_CONSTRAINTS)
    } catch (e) {
        const name = (e as { name?: string } | null)?.name
        throw new CameraError(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable')
    }
    const track = stream.getVideoTracks()[0]
    const s = track?.getSettings?.() ?? {}
    return {
        stream,
        facts: {
            label: (track?.label ?? '').slice(0, 80),
            width: s.width ?? 0,
            height: s.height ?? 0,
            reportedFps: s.frameRate ?? 0,
        },
    }
}

export function closeCamera(stream: MediaStream | null): void {
    stream?.getTracks().forEach((t) => t.stop())
}
