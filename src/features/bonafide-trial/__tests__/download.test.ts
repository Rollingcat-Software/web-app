import { afterEach, describe, expect, it, vi } from 'vitest'
import { gzipBytes } from '../download'

/** The text a gzip stream holds, read back with the platform's own decompressor. */
async function gunzip(bytes: Uint8Array): Promise<string> {
    const stream = new DecompressionStream('gzip')
    const writer = stream.writable.getWriter()
    void writer.write(bytes)
    void writer.close()
    return new Response(stream.readable).text()
}

describe('session file download', () => {
    afterEach(() => vi.unstubAllGlobals())

    it.skipIf(typeof CompressionStream !== 'function')('gzips the session text and it reads back unchanged', async () => {
        const text = JSON.stringify({ schema: 'fivtrial/1', landmarks: 'AAAA'.repeat(4000) })
        const gz = await gzipBytes(text)
        expect(gz).not.toBeNull()
        expect(gz!.length).toBeLessThan(text.length / 10)
        expect(await gunzip(gz!)).toBe(text)
    })

    it('reports no gzip where the browser has no CompressionStream, so the plain file is kept', async () => {
        vi.stubGlobal('CompressionStream', undefined)
        expect(await gzipBytes('{}')).toBeNull()
    })
})
