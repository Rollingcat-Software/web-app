# Authors' bona fide session page (Paper B)

Status: public page for the paper's co-authors, owner decision 2026-12-11. Each
co-author runs the bona fide session from home, in their own browser with their
own webcam, and sends one file to the session lead.

This page is the browser twin of the bench tool in `fivucsas-papers`
(`paper-B-puzzle-pad/bench/bonafide/`: `PROTOCOL.md`, `TALIMAT_TR.md`,
`schedule.py`, `store.py`). It is not the server-backed live trial of
[`AUTHOR_TRIAL.md`](AUTHOR_TRIAL.md), which needs an access code and a backend.

## Route

`/author-trial/bonafide`. It is public (no login), linked from nowhere, and
`noindex`: a `robots` meta tag while the page is mounted, and an
`X-Robots-Tag: noindex, nofollow` header from `nginx.conf` and `public/.htaccess`
for every path under `/author-trial`.

The route is not `/author-trial` because that path already serves the live trial
page of the server-backed lane (PR 271); both pages stay.

## What a participant does

1. Types the participant code (`P1` to `P99`) and ticks the Turkish consent
   (the text of `TALIMAT_TR.md`, dated the day of the session). Optionally says
   the lighting and the camera kind.
2. Opens the camera and sees a framing check (distance and centring).
3. Does 56 attempts: 4 rounds of the 14 face challenges, in the seeded order of
   the bench's `schedule.py`. Each attempt: a 3 s countdown, then a fixed 4.0 s
   capture window. One submission per attempt, no retry after a rejection; a
   tick or a cross follows each attempt. A pause between rounds.
4. A "technical problem" button (key `X`) excludes the attempt and appends the
   same challenge at the end of the session. Three voids in a row pause the page.
5. At the end sees the passed count per challenge and downloads one file.

The progress line is dots, the challenges are animated pictograms, and every
string is in the app's i18n (`bonafideTrial.*`, Turkish and English).

## How it measures

Per frame the page runs the engine's own pieces on the camera video:
`BiometricEngine` face detector (the same MediaPipe Face Landmarker options as
the bench), `HeadPoseEstimator`, `FaceMetricsCalculator` and `BiometricPuzzle`.
The engine is not changed. `FrameProcessor` is not used, because it reads pixels
back through a canvas for its quality and liveness checks.

The capture clock is the video frame's capture time (`requestVideoFrameCallback`).
Frames before the window start are dropped, frames after 4.0 s are dropped, and
a hidden tab voids the attempt.

## File format: `<YYYYMMDD>-<code>.fivtrial.json`

Top-level keys, in this order:

| Key | Content |
|---|---|
| `schema` | `fivtrial/1` |
| `session` | the bench's `session.json` fields (participant, consent date and text hash, window and countdown, engine, landmarker options, host and camera facts, conditions, `complete` / `stopped`) plus `landmark_hash_rule` |
| `schedule` | the 56 slots (`attempt`, `round`, `position`, `challenge`, plus the re-appended replacements), the seed, and the SHA-256 of the canonical schedule |
| `attempts` | one row per attempt, field names identical to `ATTEMPT_FIELDS` of `store.py` that a browser can produce |
| `landmarks` | `landmarks/aNNN.npz` key to `{t, lm, mat, ok, fps, width, height}` |
| `summary` | scheduled, submitted, excluded, passed by the client engine, passed per challenge |

Landmark entries use Python's precision. `t` is float64 milliseconds from the
window's first frame, `lm` float32 of shape `(n, 478, 3)`, `mat` float64 of shape
`(n, 4, 4)` (row-major, the transpose of MediaPipe's column-major data, as
`pose_from_matrix` expects), `ok` uint8, `fps` float64 from `(n-1)*1000/(t[-1]-t[0])`,
`width` and `height` integers. A frame without a face is a NaN row with `ok = 0`.
Each array is `{dtype, shape, b64}`: base64 of the little-endian bytes (JSON cannot
hold NaN). A full 56-attempt session measured 53 MB at 30 fps.

`attempts[i].landmarks_sha256` is the SHA-256 over the little-endian bytes of
`t`, `lm`, `mat`, `ok`, then `fps` (float64), `width` and `height` (int64).

`outcome` is `CLIENT_COMPLETED`, `CLIENT_NO_COMPLETION` or `EXCLUDED`. The bench's
`PASS` / `SERVER_REJECT` come from the v2 server verifier, which a browser cannot
run. `passed` is the tick the participant saw. `completions` is 0 or 1 (the engine
stops being asked after the first completion; the window keeps recording).
The real scoring is done later, from the landmarks, by `analyze --rescore`.

## What it cannot measure

- The passive detectors (MiniFASNet, Xception and the like) need pixels. No frame
  is kept, so `detectors` is `off` and no detector score is in the file.
- No server verdict and no return-tail wait of the bench's server path.
- The face tracker is a shared singleton of the engine and cannot be reset per
  attempt, as the bench does.
- Timing depends on the participant's browser; `capture_fps` is recorded per attempt.

## No frame is ever kept

Structural, not a promise: the feature has no canvas, never reads pixels, never
encodes or records the video, and builds one `Blob`, from the finished JSON text
(`download.ts`). Two guards enforce it:
`src/features/bonafide-trial/__tests__/noPixels.test.ts` scans the sources (and
proves the scan on planted violations), and a lint override in `.eslintrc.cjs`
restricts the same APIs and imports. Before the file is built, `assertNoMedia`
refuses any key or array outside the format above. Nothing is uploaded: the page
makes no request of its own after the model files load.

## Code

`src/features/bonafide-trial/` (`schedule.ts` and `pythonRandom.ts` port
`schedule.py`; `attemptMachine.ts` is the pure state machine; `windowCapture.ts`,
`frameLoop.ts`, `judge.ts` drive the engine; `sessionFile.ts` and `trace.ts` build
the file) and `src/pages/BonafideTrialPage.tsx`.
Tests: `npx vitest run src/features/bonafide-trial`. The schedule test compares
against values computed by the Python bench tool for several participant and seed
pairs.

## Follow-ups

- A converter in `fivucsas-papers` from `.fivtrial.json` to
  `bench/data/bonafide/<date>-<code>/` so `python -m bonafide.analyze --rescore`
  reads it.
- Deploy to `app.fivucsas.com`.
