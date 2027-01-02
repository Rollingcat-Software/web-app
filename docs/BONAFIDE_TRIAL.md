# Authors' bona fide session page (Paper B)

Status: public page for the paper's co-authors, owner decision 2026-12-11. Each
co-author runs the bona fide session from home, in their own browser with their
own webcam, and hands one file to the session lead.

This page is the browser twin of the bench tool in `fivucsas-papers`
(`paper-B-puzzle-pad/bench/bonafide/`: `PROTOCOL.md`, `TALIMAT_TR.md`,
`schedule.py`, `store.py`). It is not the server-backed live trial of
[`AUTHOR_TRIAL.md`](AUTHOR_TRIAL.md), which needs an access code and a backend.

## Route

`/author-trial/bonafide` (`src/App.tsx`). It needs no login and is not linked from
the app's navigation. It is `noindex, nofollow`: while the page is mounted,
`useNoIndex.ts` replaces the shell's `<meta name="robots">`, and `nginx.conf` and
`public/.htaccess` send an `X-Robots-Tag` header for `/author-trial` paths.

The route is not `/author-trial`, which already serves the live trial page of the
server-backed lane; both pages stay.

## Run it on your own computer

After `npm ci`, in the repository folder:

```
npm run bonafide
```

It builds the production page, serves it at
`http://127.0.0.1:4330/author-trial/bonafide` and opens that address in the default
browser. Ctrl+C stops it. The server listens on the loopback address only and has no
backend; the internet is needed for the face model and its runtime, as on the public
site. The page, the measurement and the file are the same as there
(`scripts/bonafide-local.mjs`). Use this command for a session, not the dev server.
The file names the commit that was built (`engine.app_version`); all authors must use the
same commit, because sessions of different builds are not pooled. The command stops when
tracked files differ from the commit.

## What a participant does

1. Types the participant code (`P1` to `P99`) and reads the consent. The consent is
   three paragraphs in the page's language (Turkish or English). Ticking it replaces
   the signed paper self-declaration (`öz-onam`) of `TALIMAT_TR.md`. A tick is for the
   code typed: a changed code needs a new tick. Optionally says the lighting and the
   camera kind.
2. Opens the camera and sees a framing check (distance and centring).
3. Reads the legend: the 14 movements, and that a cross is a result with no retry.
4. Does 56 attempts: 4 rounds of the 14 face challenges, in the seeded order of the
   bench's `schedule.py`. Each attempt: a 3 s countdown, then a fixed 4.0 s capture
   window. One submission per attempt; a rejection is never repeated. A tick or a
   cross follows each attempt. Between rounds the page waits for SPACE.
5. A void control (key `X`) is read only inside the 4.0 s window, as the bench reads
   it. A void excludes the attempt and appends the same challenge at the end of the
   session. "Finish early" asks for a second press; a stop inside a window excludes
   that attempt with the reason `stopped`. Three voids in a row pause the page.
6. At the end sees the passed count per challenge and downloads one file. It hands the
   file to the session lead in person, on a USB stick or as an encrypted zip (no
   email attachment, no cloud share), and deletes its own copy once the session lead
   confirms receipt (`TALIMAT_TR.md`, "Teslim").

Every string is in the app's i18n (`bonafideTrial.*`, Turkish and English).

Limits of the page:

- No resume after a reload: the file is the only copy of the session, and the page
  warns before the tab closes. A reload loses the session.
- A window with fewer than `MIN_WINDOW_FRAMES` (12) processed frames is a camera
  failure: the attempt is excluded and its challenge appended, as the bench does for
  a read failure.
- The screen is kept on during the attempts where the browser offers the Screen Wake
  Lock API; elsewhere the participant keeps the screen on by hand.
- When the face model fails to load, the camera stage offers a retry, which reloads
  the page.

## Consent

The text is `bonafideTrial.consent.p1` to `p3` in `src/i18n/locales/tr.json` (primary)
and `en.json`. Its version is `CONSENT_VERSION` in
`src/features/bonafide-trial/protocol.ts` (`fivtrial-consent/2`); bump it when the
wording changes.

What it says:

- Only the face model and its runtime are downloaded from third-party hosts:
  `cdn.jsdelivr.net` (the MediaPipe runtime) and `storage.googleapis.com` (the face
  model). The hosts come from the URLs the engine loads (`src/config/cdn.ts`), not from
  a second list. No image and no landmark data leaves the device.
- Recorded: the pseudonymous code, the attempt order, the requested movement, the pass
  or fail result and the reason for a rejection, the timings, the landmark sequences
  and, per attempt, how many frames the camera timed itself.
- The landmark sequences stay in a supervised local archive and are not published. The
  paper reports only aggregate numbers.
- Retention: deleted 24 months after the paper's first publication and at the latest
  by 31 December 2028, whichever is earlier. A withdrawal deletes all the participant's
  records at once.

The file records `consent_date`, `consent_utc`, `consent_text_sha256` (the SHA-256 of
the three paragraphs as shown, joined by newlines), `consent_version` and
`consent_locale`.

## How it measures

Per frame the page runs the engine's MediaPipe Face Landmarker (`FaceDetector.ts`),
with the engine's head-pose estimator and metrics calculator (`headPoseEstimator`,
`metricsCalculator`). The bench's `capture.py` names its landmarker options as the web
client's (`bx7.landmarks.extract`), and its `tests/test_capture.py` fails when the two
drift apart. The engine itself is not changed. `FrameProcessor` is not used: it works
on canvas pixels, which this page never reads.

The capture clock is the video frame's capture time (`requestVideoFrameCallback`)
where the browser gives it; the file records the share of frames it timed
(`captured_by_camera_share`). Frames before the window start and after 4.0 s are
dropped, and a hidden tab voids the attempt.

## File format: `<YYYYMMDD>-<code>.fivtrial.json`, schema `fivtrial/2`

Where the browser has `CompressionStream` the download is gzipped
(`<YYYYMMDD>-<code>.fivtrial.json.gz`); otherwise it is the plain `.json`.

Top-level keys, in this order:

| Key | Content |
|---|---|
| `schema` | `fivtrial/2` |
| `session` | the bench's `session.json` fields (participant, the consent fields above, window and countdown, engine, landmarker options, host and camera facts, conditions, `complete` / `stopped`), plus `captured_by_camera_share`, `landmark_unit` and `landmark_hash_rule` |
| `schedule` | the 56 slots (`attempt`, `round`, `position`, `challenge`, plus the re-appended replacements), the seed, and the SHA-256 of the canonical schedule |
| `attempts` | one row per attempt; the field names are those of `ATTEMPT_FIELDS` in `store.py` that a browser can produce |
| `landmarks` | `landmarks/aNNN.npz` key to `{t, lm, mat, ok, fps, width, height}` |
| `summary` | scheduled, submitted, excluded, passed by the client engine, passed per challenge |

Landmark entries (`fivtrial/2`):

- `t`: float64, milliseconds from the window's first frame.
- `lm`: int16, shape `(n, 478, 3)`, in units of 1e-4 of a normalised image coordinate,
  clamped to +-20000 and rounded half up, as the web trace does. A frame without a face
  is a row of zeros. (`fivtrial/1` stored float32.)
- `mat`: float64, shape `(n, 4, 4)`, row-major: `M[r][c]` is MediaPipe's column-major
  value `data[c*4 + r]`. NaN for a frame without a face.
- `ok`: bool, one byte per frame, 0 or 1: a face was tracked.
- `fps`: float64, `(n-1)*1000/(t[-1]-t[0])`. `width` and `height`: integers.

Each array is `{dtype, shape, b64}`: base64 of the little-endian bytes in C order (base64
keeps the NaN bits). Decode with `numpy.frombuffer` using `<i2`, `<f8` or `bool`, then
reshape to `shape`.

`attempts[i].landmarks_sha256` is the SHA-256 over the little-endian bytes of one
attempt's stored arrays, in this order: `t` (f8), `lm` (i2, the stored int16 values),
`mat` (f8), `ok` (u1), then `fps` (f8), `width` (i8) and `height` (i8). It covers the
bytes exactly as the file stores them, after quantisation. The bench's `store.py`
hashes the whole `.npz` file instead, so the two values differ by design. To check a
row, decode the arrays and hash them the same way.

Other attempt fields: `outcome` is `CLIENT_COMPLETED`, `CLIENT_NO_COMPLETION` or
`EXCLUDED`. The bench's `PASS` and `SERVER_REJECT` come from the v2 server verifier,
which a browser cannot run. `passed` is the tick the participant saw. `completions` is
0 or 1 (the engine stops being asked after the first completion; the window keeps
recording). The real scoring is done later, from the landmarks, by `analyze --rescore`.

Sizes, measured on 2026-12-11 with a temporary probe that is not committed: a synthetic
56-attempt session at 30 fps, 120 frames per 4.0 s window, a face in every frame, jitter
0.001 in normalised units. The landmark arrays of both formats come from the same run.

| Format | Landmark arrays | Whole file |
|---|---|---|
| `fivtrial/1`, float32, plain JSON | 52.64 MB | 52.68 MB (earlier run) |
| `fivtrial/1`, float32, gzipped | 38.43 MB | 38.20 MB (earlier run) |
| `fivtrial/2`, int16, plain JSON | 26.94 MB | 26.98 MB |
| `fivtrial/2`, int16, gzipped | 18.71 MB | 18.71 MB |

The gzipped download is under the 20 MB target (18.71 MB at 30 fps). The plain-JSON
fallback, used where `CompressionStream` is missing, is 26.98 MB and is above that
target. A 60 fps camera roughly doubles the file (an estimate, not measured), so the
frame rate is a known limit of this format (see Follow-ups). The synthetic session has
a face in every frame; a real session with lost faces has zero rows and is smaller.

## What it cannot measure

- The passive detectors (MiniFASNet, Xception and the like) need pixels. No frame is
  kept, so `detectors` is `off` and no detector score is in the file.
- No server verdict and no return-tail wait of the bench's server path.
- The face tracker is a shared singleton of the engine and cannot be reset per attempt,
  as the bench does.
- Timing depends on the participant's browser; `fps` is recorded per attempt.

## No frame is ever kept

Structural, not a promise: the feature has no canvas, never reads pixels, never encodes
or records the video, and builds one `Blob`, from the finished JSON text (`download.ts`,
gzipped where the browser can). Two guards enforce it:
`src/features/bonafide-trial/__tests__/noPixels.test.ts` scans the sources (and proves
the scan on planted violations), and a lint override in `.eslintrc.cjs` restricts the
same APIs and imports, the network and browser storage included. Before the file is
built, `assertNoMedia` refuses any key or array outside the format above. Nothing is
uploaded: the page makes no request of its own after the model files load, and it
stores nothing in the browser.

## Code

`src/features/bonafide-trial/`: `schedule.ts` and `pythonRandom.ts` port `schedule.py`;
`attemptMachine.ts` is the pure state machine; `windowCapture.ts`, `frameLoop.ts` and
`judge.ts` drive the engine; `trace.ts` builds the landmark arrays; `sessionFile.ts`
builds the file; `download.ts` saves it; `wakeLock.ts` keeps the screen on;
`useNoIndex.ts` marks the page noindex; `protocol.ts` holds the constants and the consent
keys; `useBonafideSession.ts` is the orchestration and `components/` the screens. The
page is `src/pages/BonafideTrialPage.tsx`.

Tests: `npx vitest run src/features/bonafide-trial`. The schedule test checks the 56
challenges per participant and seed against `__tests__/fixtures/schedule-python.json`,
the output of the bench's `schedule.py`.

## Follow-ups

- A converter in `fivucsas-papers` from `.fivtrial.json` to `bench/data/bonafide/<date>-<code>/`
  so `python -m bonafide.analyze --rescore` reads it.
- A 60 fps camera doubles the file. Before such a camera is used, choose a layout that
  keeps the gzipped download under 20 MB there (for example int16 differences from the
  previous frame, or the bytes of each int16 split into planes), and bump the format.
- The quantisation constants (`LANDMARK_SCALE`, `LANDMARK_ABS_MAX` in `protocol.ts`) mirror
  `COORD_SCALE` and `COORD_ABS_MAX` in `biometric-puzzles/puzzleTrace.ts`; share one
  definition.
- Deploy to `app.fivucsas.com`.
