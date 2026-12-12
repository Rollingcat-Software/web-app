import { Box } from '@mui/material'
import type { Framing } from '../framing'

const COLORS: Record<Framing, string> = {
    loading: '#6b7280',
    noFace: '#ef4444',
    tooFar: '#f59e0b',
    tooClose: '#f59e0b',
    offCenter: '#f59e0b',
    good: '#34d399',
}

interface Props {
    setVideo: (el: HTMLVideoElement | null) => void
    size: 'large' | 'small'
    framing: Framing
}

/**
 * The mirrored camera preview with an oval guide that turns green when the face
 * is well framed. The video element only plays the stream; this component draws
 * nothing from it (no canvas, no pixel read).
 */
export default function CameraView({ setVideo, size, framing }: Props) {
    const color = COLORS[framing]
    const width = size === 'large' ? 'min(100%, 420px)' : 'min(46vw, 168px)'
    return (
        <Box
            sx={{
                position: 'relative',
                width,
                aspectRatio: '4 / 3',
                borderRadius: 3,
                overflow: 'hidden',
                bgcolor: '#000',
                outline: `3px solid ${color}`,
                transition: 'width .3s ease, outline-color .2s ease',
                flex: 'none',
            }}
        >
            <video
                ref={setVideo}
                autoPlay
                muted
                playsInline
                aria-hidden
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
            />
            <svg viewBox="0 0 100 75" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden>
                <ellipse cx="50" cy="37.5" rx="17" ry="24" fill="none" stroke={color} strokeWidth="1.2" strokeDasharray={framing === 'good' ? undefined : '3 2'} />
            </svg>
        </Box>
    )
}
