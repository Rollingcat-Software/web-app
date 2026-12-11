// Lint warning ratchet policy (P1-Q10, QUALITY_REVIEW_2026-05-01 §T4.2):
// `npm run lint` enforces `--max-warnings <N>` in package.json. The cap is
// pinned to the *current* count on `main` and may only ever ratchet down.
// When opening a PR that fixes warnings, lower the cap by exactly the number
// you fixed. The cap is NEVER increased — if a new warning is introduced,
// fix it instead of bumping the cap. The cap is the floor: drift up = revert.

// The authors' bona fide session keeps landmark numbers only: no picture, no
// frame, no network, no browser storage (docs/BONAFIDE_TRIAL.md). One list, read
// both as a member name (`window.fetch`) and as a global (`fetch`).
const BONAFIDE_FORBIDDEN_NAMES = [
    // pixels, frames and encoders
    'getImageData', 'putImageData', 'toBlob', 'toDataURL', 'drawImage', 'captureStream', 'createImageBitmap', 'getContext',
    'MediaRecorder', 'ImageCapture', 'OffscreenCanvas', 'ImageData', 'VideoFrame', 'ImageDecoder',
    'MediaStreamTrackProcessor', 'VideoEncoder',
    // network: nothing leaves the device
    'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'RTCPeerConnection',
    // browser storage: nothing is kept in the browser
    'localStorage', 'sessionStorage', 'indexedDB',
]
const BONAFIDE_MESSAGE = 'The bona fide session keeps landmark numbers only: it reads no pixels, records no frame, sends nothing and stores nothing in the browser (see docs/BONAFIDE_TRIAL.md).'

module.exports = {
    root: true,
    env: {browser: true, es2020: true},
    extends: [
        'eslint:recommended',
        'plugin:@typescript-eslint/recommended',
        'plugin:react-hooks/recommended',
    ],
    ignorePatterns: ['dist', '.eslintrc.cjs'],
    parser: '@typescript-eslint/parser',
    plugins: ['react-refresh'],
    rules: {
        'react-refresh/only-export-components': [
            'warn',
            {allowConstantExport: true},
        ],
        '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_'}],
        'no-console': ['warn', {allow: ['warn', 'error']}],
        'no-debugger': 'error',
        'prefer-const': 'error',
        '@typescript-eslint/no-explicit-any': 'warn',
    },
    overrides: [
        {
            // The bona fide session (see BONAFIDE_FORBIDDEN_NAMES). Its files are
            // excluded from the generic `src/**` override below, so this override is
            // the only one that sets `no-restricted-syntax` for them; the generic
            // selectors are repeated here as errors.
            // `bonafide-trial/__tests__/noPixels.test.ts` scans the same folder.
            files: ['src/features/bonafide-trial/**/*.ts', 'src/features/bonafide-trial/**/*.tsx', 'src/pages/BonafideTrialPage.tsx'],
            excludedFiles: ['src/features/bonafide-trial/__tests__/**'],
            rules: {
                'no-restricted-properties': [
                    'error',
                    ...BONAFIDE_FORBIDDEN_NAMES.map((property) => ({ property, message: BONAFIDE_MESSAGE })),
                ],
                'no-restricted-globals': [
                    'error',
                    ...BONAFIDE_FORBIDDEN_NAMES.map((name) => ({ name, message: BONAFIDE_MESSAGE })),
                ],
                'no-restricted-imports': [
                    'error',
                    {
                        patterns: [
                            {
                                group: ['**/FrameProcessor', '**/faceCropper', '**/faceCropGeometry', '**/image-utils', '**/useQualityAssessment'],
                                message: 'These read or crop video pixels (or create a canvas); the bona fide session must not use them.',
                            },
                        ],
                    },
                ],
                'no-restricted-syntax': [
                    'error',
                    {
                        selector: "CallExpression[callee.property.name='createElement'][arguments.0.value='canvas']",
                        message: 'The bona fide session creates no canvas: it never reads or draws a frame.',
                    },
                    {
                        selector: "MemberExpression[object.name='err'][property.name='message']",
                        message: 'Use formatApiError(err, t) instead of raw err.message — see CLAUDE.md.',
                    },
                    {
                        selector: "MemberExpression[property.name='VITE_API_BASE_URL']",
                        message: 'Do not read import.meta.env.VITE_API_BASE_URL directly. Import { config } from "@config/env" — see QUALITY_REVIEW_2026-05-01.md §P0-Q1.',
                    },
                ],
            },
        },
        {
            // FE-H2: forbid raw `err.message` access in src/ app code so error
            // surfaces are forced through formatApiError(err, t). The helper
            // file itself and tests are exempt. Starts as `warn` to surface
            // the existing call sites without blocking CI; flip to `error`
            // once those 8 offenders are migrated.
            //
            // P0-Q1 (QUALITY_REVIEW_2026-05-01): forbid direct
            // `import.meta.env.VITE_API_BASE_URL` reads outside the
            // centralized config module. All callers must import from
            // `@config/env` so we have one place to fail fast at boot
            // when the env var is unset.
            files: ['src/**/*.ts', 'src/**/*.tsx'],
            excludedFiles: [
                'src/utils/formatApiError.ts',
                'src/config/env.ts',
                'src/vite-env.d.ts',
                'src/**/*.test.ts',
                'src/**/*.test.tsx',
                'src/**/__tests__/**',
                'src/test/**',
                'src/features/bonafide-trial/**',
                'src/pages/BonafideTrialPage.tsx',
            ],
            rules: {
                'no-restricted-syntax': [
                    'warn',
                    {
                        selector: "MemberExpression[object.name='err'][property.name='message']",
                        message:
                            'Use formatApiError(err, t) instead of raw err.message — see CLAUDE.md.',
                    },
                    {
                        selector:
                            "MemberExpression[property.name='VITE_API_BASE_URL']",
                        message:
                            'Do not read import.meta.env.VITE_API_BASE_URL directly. Import { config } from "@config/env" — see QUALITY_REVIEW_2026-05-01.md §P0-Q1.',
                    },
                ],
            },
        },
    ],
}
