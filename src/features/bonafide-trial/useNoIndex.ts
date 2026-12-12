import { useEffect } from 'react'

/**
 * Marks the page `noindex, nofollow` for as long as it is mounted, by replacing
 * the single `<meta name="robots">` of the SPA shell, and puts it back on leave.
 * The nginx and Apache configs add the same signal as an `X-Robots-Tag` header.
 */
export function useNoIndex(): void {
    useEffect(() => {
        let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
        const created = !meta
        const previous = meta?.getAttribute('content') ?? null
        if (!meta) {
            meta = document.createElement('meta')
            meta.name = 'robots'
            document.head.appendChild(meta)
        }
        meta.setAttribute('content', 'noindex, nofollow')
        return () => {
            if (!meta) return
            if (created) meta.remove()
            else if (previous !== null) meta.setAttribute('content', previous)
        }
    }, [])
}
