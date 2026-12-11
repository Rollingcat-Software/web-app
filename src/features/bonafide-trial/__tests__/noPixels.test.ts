/**
 * The session keeps landmark numbers, never a picture. These tests make that
 * structural: a scan of every source file of the feature and its page for the
 * APIs that could read, draw, encode or record a frame, and a scan of what the
 * feature imports. The same list is the ESLint override of `.eslintrc.cjs`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const FEATURE = join(process.cwd(), 'src/features/bonafide-trial')
const PAGE = join(process.cwd(), 'src/pages/BonafideTrialPage.tsx')

/** API names that touch pixels or media encoders, each as a word. */
const FORBIDDEN_WORDS = [
    'getImageData',
    'putImageData',
    'createImageData',
    'toBlob',
    'toDataURL',
    'drawImage',
    'captureStream',
    'createImageBitmap',
    'MediaRecorder',
    'ImageCapture',
    'OffscreenCanvas',
    'ImageData',
    'VideoFrame',
    'ImageDecoder',
    'getContext',
    // the network and browser storage: nothing leaves the device, nothing is kept in the browser
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'sendBeacon',
    'RTCPeerConnection',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    // encoders that could turn frames into a file
    'MediaStreamTrackProcessor',
    'VideoEncoder',
]
/** Modules that crop a frame into a canvas or read pixels back. */
const FORBIDDEN_IMPORTS = ['FrameProcessor', 'faceCropper', 'faceCropGeometry', 'image-utils', 'useQualityAssessment']

function violationsIn(source: string, file: string): string[] {
    const out: string[] = []
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    for (const w of FORBIDDEN_WORDS) if (new RegExp(`\\b${w}\\b`).test(code)) out.push(`${file}: ${w}`)
    if (/<canvas\b/i.test(code) || /createElement\(\s*['"`]canvas['"`]/.test(code)) out.push(`${file}: canvas element`)
    for (const m of code.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
        if (FORBIDDEN_IMPORTS.some((f) => m[1].endsWith(f) || m[1].includes(`/${f}`))) out.push(`${file}: import ${m[1]}`)
    }
    // The one Blob wraps the JSON text of the finished file.
    if (/new\s+Blob\s*\(/.test(code) && !file.endsWith('download.ts')) out.push(`${file}: Blob outside download.ts`)
    return out
}

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) return name === '__tests__' ? [] : sources(p)
        return /\.(ts|tsx)$/.test(name) ? [p] : []
    })
}

describe('no frame is ever kept', () => {
    const files = [...sources(FEATURE), PAGE]

    it('scans the whole feature and its page', () => {
        expect(files.length).toBeGreaterThan(12)
        expect(files.map((f) => relative(process.cwd(), f).replace(/\\/g, '/'))).toContain('src/features/bonafide-trial/frameLoop.ts')
    })

    it('uses no canvas, no pixel read, no encoder, no recorder', () => {
        const found = files.flatMap((f) => violationsIn(readFileSync(f, 'utf8'), relative(process.cwd(), f).replace(/\\/g, '/')))
        expect(found).toEqual([])
    })

    it('would notice a planted violation', () => {
        expect(violationsIn('ctx.getImageData(0, 0, 1, 1)', 'x.ts')).toEqual(['x.ts: getImageData'])
        expect(violationsIn("canvas.toBlob(cb)\nconst r = new MediaRecorder(stream)", 'x.ts').sort()).toEqual(['x.ts: MediaRecorder', 'x.ts: toBlob'])
        expect(violationsIn("document.createElement('canvas')", 'x.ts')).toEqual(['x.ts: canvas element'])
        expect(violationsIn("import { FrameProcessor } from '@/lib/biometric-engine/core/FrameProcessor'", 'x.ts')).toEqual([
            'x.ts: import @/lib/biometric-engine/core/FrameProcessor',
        ])
        expect(violationsIn('new Blob([video])', 'x.ts')).toEqual(['x.ts: Blob outside download.ts'])
        expect(violationsIn('new Blob([text])', 'src/download.ts')).toEqual([])
        // a comment that merely names an API is not a use of it
        expect(violationsIn('// never call getImageData here\n/* toBlob */ const a = 1', 'x.ts')).toEqual([])
    })

    it('catches each network, storage, encoder and canvas API by name', () => {
        const planted: Array<[string, string]> = [
            ['fetch', "await fetch('/api/upload', { method: 'POST', body: frame })"],
            ['XMLHttpRequest', 'const xhr = new XMLHttpRequest()'],
            ['WebSocket', "const ws = new WebSocket('wss://example.test')"],
            ['EventSource', "const es = new EventSource('/events')"],
            ['sendBeacon', "navigator.sendBeacon('/log', frame)"],
            ['RTCPeerConnection', 'const pc = new RTCPeerConnection()'],
            ['localStorage', "localStorage.setItem('code', 'P1')"],
            ['sessionStorage', "sessionStorage.setItem('code', 'P1')"],
            ['indexedDB', "indexedDB.open('trial')"],
            ['MediaStreamTrackProcessor', 'const reader = new MediaStreamTrackProcessor({ track }).readable'],
            ['VideoEncoder', 'const encoder = new VideoEncoder({ output, error })'],
            ['canvas element', "document.createElement('canvas')"],
        ]
        for (const [name, code] of planted) expect(violationsIn(code, 'x.ts')).toEqual([`x.ts: ${name}`])
    })

    it('reads the video only through the detector: the loop never touches a frame itself', () => {
        const loop = readFileSync(join(FEATURE, 'frameLoop.ts'), 'utf8')
        // the video element is handed to the engine's detector (and read for its size and time)
        expect(loop).toMatch(/this\.detector\.detect\(video, started\)/)
    })
})
