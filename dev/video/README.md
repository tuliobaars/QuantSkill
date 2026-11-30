# Promo videos: how they are made

## Quick start (macOS)

```sh
brew install ffmpeg poppler                               # poppler is optional: pypdfium2 also works
python3 -m pip install -r dev/video/requirements.txt
python3 -m playwright install chromium
python3 dev/video/make.py doctor                          # checks everything and prints any fix needed
python3 dev/video/make.py                                 # builds both videos into media/
```

On macOS the voice-over uses the built-in `say` command. It picks the best English voice
you have installed. Premium or Enhanced voices sound much better than the default Samantha.
To download one, go to System Settings > Accessibility > Spoken Content > System voice > Manage Voices.
You can also choose a voice yourself: `python3 dev/video/make.py --say-voice "Ava (Premium)"`.
To list the installed voices, run `say -v "?"`.
To skip the voice entirely, run `python3 dev/video/make.py --only teaser`.

If you use Anaconda, run everything with the same `python3` you used for `pip install`.
Make sure Homebrew's `ffmpeg` comes first on `PATH`; `make.py doctor` shows which one is used.
The `MallocStackLogging: ...` lines come from your shell environment (`unset MallocStackLogging`) and are harmless.

The first run records the app footage (about 15–30 minutes, depending on the machine) and then renders
(about 10 minutes). Later runs reuse the footage; add `--reshoot` to record it again.

## Commands

```sh
python3 dev/video/make.py              # reuse recorded footage if present
python3 dev/video/make.py --only teaser|launch
python3 dev/video/make.py --voice auto|human|say|pico
python3 dev/video/make.py --reshoot    # re-record the app footage as well
python3 dev/video/make.py mux          # only re-mix audio, captions and posters
```

Intermediate files go to `$QS_VIDEO_BUILD` (default `/tmp/qsvideo`, about 3 GB of frames).

| Step | File | What it does |
|------|------|--------------|
| 1 | `vo.py` + `vo_script.json` | Voice-over: one clip per sentence, cleaned up (EQ, compression, small room), with timings. |
| 2 | `shots.py` + `recorder.py` | Records the real app (standalone HTML build, plus Shiny mode against the protocol stand-in from `dev/simulate/cohort.py`) as 60 fps frames. |
| 3 | `stage/` + `render.py` | Edits the films: `stage/teaser.js` and `stage/launch.js` are timelines for a small motion-graphics engine (`stage/stage.js`) that runs in Chromium. |
| 4 | `music.py` | Original music and sound design, synthesised with numpy. No samples or loops. |
| 5 | `make.py` | Mixes the audio, normalises loudness, muxes, burns in captions, writes SRT and posters. |

## Deterministic capture

Headless Chromium with no GPU can't screen-record smoothly, so the recorder
never records in real time. It steps a virtual clock one frame at a time:

* Playwright's clock API fakes `Date`, timers, `requestAnimationFrame` and `performance.now`.
* Every CSS animation or transition is paused as it starts. On each frame it is
  seeked forward by the same 1/60 s (`document.getAnimations()`).
* `Math.random` is seeded, so question selection, shuffles and confetti repeat exactly.
* The cursor is drawn into the page and drives the real mouse, so hover states are real. Its moves are eased Bézier arcs.
* Expensive backdrop blurs are swapped for look-alikes during capture. This keeps frames to about 0.25 s each at 2880×1620.

The result is perfectly smooth 60 fps footage whatever the machine's speed.
`recorder.mark(name)` stores frame indices for events such as clicks. The timelines
use these names (`M('quiz', 'q0_stake')`), so re-recording doesn't break the edit.
They are also used to place UI click sounds in the mix.

## Editing

The timelines are plain JavaScript. Each item has a start and end time in seconds:

* `clip`: footage in a browser window or full-bleed, with keyframes for the camera (zoom and focus point) and the window (position, scale, 3-D tilt).
* `text`: kinetic type, word by word or letter by letter (`rise`, `slam`, `pop`, `blur`).
* `custom`: anything else, for example the PDF fan, the IRT chart, the "three ways" tiles and the end card.

To preview without rendering the whole film:

```sh
python3 dev/video/render.py launch --preview 1 --t0 20 --t1 30   # one still per second
```

## Voice-over

`--voice auto` picks the first of these that is available:

* **human**: your recordings. This is the best option for a public launch.
* **say**: the macOS built-in voice.
* **pico**: SVOX Pico on Linux (`pip install ttspico`, plus `PICO_LANG_DIR`). The shipped videos use this voice.

Synthetic voices speed up automatically if the script would overrun. The cut is warped
section by section to match whatever voice-over timing comes out (`launch.js`, `REF`/`T()`).
To use your own recording:

1. Read `vo_script.json` (or `media/QuantSkill_launch_60s_script.txt`), one WAV per sentence.
2. Save the files as `media/src/vo/s1.wav` … `s10.wav`. Any of .wav, .aiff, .m4a or .mp3 works, at any sample rate.
   Keep the whole read to about 55 s.
3. Run `python3 dev/video/make.py`.

If those files exist, `vo.py` uses them automatically. The timing, the cuts,
the music ducking and the captions all follow the new recording.

Requirements: see `requirements.txt`. You also need `ffmpeg`. libx264 is preferred;
Apple VideoToolbox is used if it's missing. libass is needed for the captioned version.
The Shiny shot uses the R server's init payload from `assets/shiny_init.json`. Regenerate it with
`Rscript dev/simulate/make_init.R` after changing the question bank.
To check the shot scripts quickly, set `QS_DRY=1`. It only keeps every 30th frame, at low quality.
Fonts: Inter (SIL Open Font License). It is stored as base64 text in `stage/inter.woff2.b64` so it survives any copy or sync tool.
