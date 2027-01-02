/**
 * Every Content Security Policy the page can be served under must let the face
 * engine load what `config/cdn.ts` names: the script bundle, the WASM runtime and
 * the face model. A browser enforces the response header AND the `<meta>` policy,
 * so each one is checked on its own.
 */
import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Plugin, type ViteDevServer } from 'vite'
import { MEDIAPIPE_FACE_MODEL_URL, MEDIAPIPE_VISION_BUNDLE_URL, MEDIAPIPE_WASM_URL } from '../cdn'

/** The sources one directive of a policy allows. */
function sources(policy: string, directive: string): string[] {
    const found = policy
        .split(';')
        .map((d) => d.trim().split(/\s+/))
        .find(([name]) => name === directive)
    return found?.slice(1) ?? []
}

function metaPolicy(html: string): string {
    return /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? ''
}

function expectEngineAllowed(policy: string): void {
    const script = sources(policy, 'script-src')
    const connect = sources(policy, 'connect-src')
    expect(script).toContain(new URL(MEDIAPIPE_VISION_BUNDLE_URL).origin)
    expect(script).toContain(new URL(MEDIAPIPE_WASM_URL).origin)
    expect(connect).toContain(new URL(MEDIAPIPE_WASM_URL).origin)
    expect(connect).toContain(new URL(MEDIAPIPE_FACE_MODEL_URL).origin)
    // Allowed by name: the policy is never opened to every host.
    for (const open of ['*', 'https:', 'http:']) {
        expect(script).not.toContain(open)
        expect(connect).not.toContain(open)
    }
}

describe('content security policy and the face engine', () => {
    let server: ViteDevServer
    let header = ''
    let html = ''

    beforeAll(async () => {
        server = await createServer({
            logLevel: 'silent',
            server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, watch: null },
            optimizeDeps: { noDiscovery: true, include: [] },
        })
        await server.listen()
        const { port } = server.httpServer?.address() as AddressInfo
        const res = await fetch(`http://127.0.0.1:${port}/author-trial/bonafide`, { headers: { accept: 'text/html' } })
        header = res.headers.get('content-security-policy') ?? ''
        html = await res.text()
    }, 60_000)

    afterAll(() => server?.close())

    it('dev server: response header', () => expectEngineAllowed(header))

    it('dev server: meta policy', () => expectEngineAllowed(metaPolicy(html)))

    it('built page: meta policy', () => {
        const plugin = server.config.plugins.find((p) => p.name === 'csp-plugin') as Plugin
        const transform = plugin.transformIndexHtml as unknown as (html: string, ctx: object) => string
        expectEngineAllowed(metaPolicy(transform('<head>', {})))
    })

    it('public/.htaccess: every policy', () => {
        const policies = [...readFileSync('public/.htaccess', 'utf8').matchAll(/Header set Content-Security-Policy "([^"]*)"/g)]
        expect(policies.length).toBeGreaterThan(0)
        policies.forEach(([, policy]) => expectEngineAllowed(policy))
    })
})
