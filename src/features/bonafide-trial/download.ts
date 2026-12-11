/**
 * Hands the finished session text to the browser's download. The only `Blob` in
 * the feature: it wraps a JSON string, never video or image data.
 */
export function downloadJson(name: string, text: string): void {
    const blob = new Blob([text], { type: 'application/json' })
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
