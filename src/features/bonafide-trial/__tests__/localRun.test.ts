/**
 * The local run (`npm run bonafide`) listens on the loopback address only and has
 * no backend: an `/api` call is never passed on to another program.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mergeConfig, preview, type InlineConfig, type PreviewServer } from 'vite'
import { buildVersion, localConfig } from '../../../../scripts/bonafide-local.mjs'

describe('local run of the bona fide page', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'bonafide-local-'))
    let server: PreviewServer

    beforeAll(async () => {
        writeFileSync(join(outDir, 'index.html'), '<title>local</title>')
        const overrides: InlineConfig = { logLevel: 'silent', build: { outDir }, preview: { port: 0, open: false } }
        server = await preview(mergeConfig(localConfig, overrides))
    }, 60_000)

    afterAll(async () => {
        await server?.close()
        rmSync(outDir, { recursive: true, force: true })
    })

    it('listens on 127.0.0.1 only', () => {
        expect((server.httpServer.address() as AddressInfo).address).toBe('127.0.0.1')
    })

    it('serves the page and proxies nothing', async () => {
        const { port } = server.httpServer.address() as AddressInfo
        const page = await fetch(`http://127.0.0.1:${port}/author-trial/bonafide`, { headers: { accept: 'text/html' } })
        expect(await page.text()).toContain('<title>local</title>')
        expect(server.config.preview.proxy).toEqual({})
    })
})

describe('the build named in the session file', () => {
    const root = mkdtempSync(join(tmpdir(), 'bonafide-version-'))
    const git = (...args: string[]) =>
        execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()

    afterAll(() => rmSync(root, { recursive: true, force: true }))

    beforeAll(() => {
        git('init', '-q')
        git('config', 'core.autocrlf', 'true')
        writeFileSync(join(root, 'a.txt'), 'one\r\n')
        mkdirSync(join(root, 'copy'))
        writeFileSync(join(root, 'copy', 'b.txt'), 'b')
        git('add', '.')
        git('commit', '-q', '-m', 'one')
    })

    it('is the commit, whatever the line endings on disk', () => {
        const commit = git('rev-parse', '--short=12', 'HEAD')
        expect(buildVersion(root)).toBe(commit)
        writeFileSync(join(root, 'a.txt'), 'one\n')
        expect(buildVersion(root)).toBe(commit)
    })

    it('refuses a copy inside another repository', () => {
        expect(() => buildVersion(join(root, 'copy'))).toThrow('not the root')
    })

    it('refuses changed files, staged or not', () => {
        writeFileSync(join(root, 'a.txt'), 'two\r\n')
        expect(() => buildVersion(root)).toThrow('a.txt')
        git('add', 'a.txt')
        expect(() => buildVersion(root)).toThrow('a.txt')
    })
})
