/**
 * Hands the finished session file to the browser's download: gzipped when the
 * browser has `CompressionStream` (`<name>.gz`), plain JSON otherwise. The only
 * `Blob` in the feature: it wraps the session's JSON text, never video or image data.
 */

/** Saves the session text and resolves to the name the file was saved under. */
export async function saveSessionFile(name: string, text: string): Promise<string> {
    let gz: Uint8Array<ArrayBuffer> | null = null
    try {
        gz = await gzipBytes(text)
    } catch {
        gz = null
    }
    if (gz) {
        saveBlob(`${name}.gz`, new Blob([gz], { type: 'application/gzip' }))
        return `${name}.gz`
    }
    saveBlob(name, new Blob([text], { type: 'application/json' }))
    return name
}

/** The gzip of a UTF-8 text, or null where the browser has no `CompressionStream`. */
export async function gzipBytes(text: string): Promise<Uint8Array<ArrayBuffer> | null> {
    if (typeof CompressionStream !== 'function') return null
    const stream = new CompressionStream('gzip')
    const writer = stream.writable.getWriter()
    const written = writer.write(new TextEncoder().encode(text)).then(() => writer.close())
    const reader = stream.readable.getReader()
    const chunks: Uint8Array[] = []
    for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
    }
    await written
    const out = new Uint8Array(new ArrayBuffer(chunks.reduce((n, c) => n + c.length, 0)))
    let offset = 0
    for (const c of chunks) {
        out.set(c, offset)
        offset += c.length
    }
    return out
}

function saveBlob(name: string, blob: Blob): void {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
