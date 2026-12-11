import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBonafideSession } from '../useBonafideSession'

vi.mock('@/lib/biometric-engine/hooks/useBiometricEngine', () => ({
    useBiometricEngine: () => ({ engine: null, isReady: false, isLoading: false, error: null }),
}))

/** A camera stream whose video track reports when it is stopped. */
function fakeStream(onStop: () => void): MediaStream {
    const track = {
        label: 'Fake camera',
        getSettings: () => ({ width: 640, height: 480, frameRate: 30 }),
        addEventListener: () => undefined,
        stop: onStop,
    }
    return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
}

/** Replaces getUserMedia with one whose answer the test decides, when it decides. */
function holdCameraRequest(): { resolve: (s: MediaStream) => void } {
    const hold = { resolve: (_s: MediaStream) => undefined }
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
            getUserMedia: () =>
                new Promise<MediaStream>((resolve) => {
                    hold.resolve = resolve
                }),
        },
    })
    return hold
}

describe('bona fide session camera', () => {
    afterEach(() => {
        Reflect.deleteProperty(navigator, 'mediaDevices')
    })

    it('releases a camera that finishes opening after the page was left', async () => {
        const stopped = vi.fn()
        const camera = holdCameraRequest()
        const { result, unmount } = renderHook(() => useBonafideSession())
        let opening: Promise<void> = Promise.resolve()
        act(() => {
            opening = result.current.startCamera()
        })
        unmount()
        await act(async () => {
            camera.resolve(fakeStream(stopped))
            await opening
        })
        expect(stopped).toHaveBeenCalledTimes(1)
    })

    it('keeps the camera of a page that is still mounted', async () => {
        const stopped = vi.fn()
        const camera = holdCameraRequest()
        const { result } = renderHook(() => useBonafideSession())
        let opening: Promise<void> = Promise.resolve()
        act(() => {
            opening = result.current.startCamera()
        })
        await act(async () => {
            camera.resolve(fakeStream(stopped))
            await opening
        })
        expect(result.current.cameraState).toBe('ready')
        expect(stopped).not.toHaveBeenCalled()
    })
})
