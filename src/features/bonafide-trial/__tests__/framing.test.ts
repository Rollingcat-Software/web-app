import { describe, expect, it } from 'vitest'
import { framingOf } from '../framing'

describe('framing check', () => {
    const W = 640
    const H = 480
    it('asks for a face, for a better distance and for centring', () => {
        expect(framingOf(null, W, H)).toBe('noFace')
        expect(framingOf({ x: 280, y: 190, width: 60, height: 80 }, W, H)).toBe('tooFar')
        expect(framingOf({ x: 100, y: 40, width: 460, height: 400 }, W, H)).toBe('tooClose')
        expect(framingOf({ x: 20, y: 150, width: 200, height: 220 }, W, H)).toBe('offCenter')
        expect(framingOf({ x: 220, y: 130, width: 200, height: 230 }, W, H)).toBe('good')
    })
})
