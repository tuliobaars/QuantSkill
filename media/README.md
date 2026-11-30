# QuantSkill: videos

| File | What |
|------|------|
| `QuantSkill_teaser_30s.mp4` | 30 s teaser with fast cuts on the beat, kinetic type and music. No voice. |
| `QuantSkill_launch_60s.mp4` | 60 s launch / overview film with voice-over: the problem, the method, the tool. |
| `QuantSkill_launch_60s_captions.mp4` | The same film with captions burned in (for autoplay without sound). Written by `python3 dev/video/make.py`; not committed to keep the repository small. |
| `QuantSkill_launch_60s.srt` | Captions for players and platforms that take a sidecar file. |
| `QuantSkill_launch_60s_script.txt` | The voice-over script with timings. |
| `*_poster.png` | Poster frames (thumbnails). |

Format: 1920×1080, 60 fps, H.264 (High, yuv420p), AAC 48 kHz stereo at 256 kb/s, with `+faststart` for the web.
Loudness: the teaser is −14 LUFS integrated (streaming / social level). The launch film is −16 LUFS
(speech), with a true peak of −1 dBTP.

## What's in them

All footage is the real app (version 2.3: scores from 0 to 10, multi-step scenarios, 0–5 interview ratings),
recorded from the standalone HTML build and from the Shiny front-end. There are no mock-ups. The people and results
are simulated: "Alex Morgan" (six areas: R, Git, CDISC, Clinical Trials, PK/PD and Async), the interview candidate,
and the 47-person team dashboard, which comes from the simulated cohort in `examples/simulated-cohort/`.
The IRT chart in the launch film is illustrative.

**Teaser** (120 BPM; cuts land on beats):
"Everyone's an expert." → self-rating (9 out of 10) → "Let's measure." → landing page → radar "Everyone is an
eight / Then we measured" → answer with a confidence stake → a multi-step scenario, one locked decision at a time →
certain but wrong → area results → profile → "Predicted 9. Measured 6.2." (R, from the recorded run) →
reality-check radar → PDF fan ("One PDF. Every skill.") → team dashboard → "HTML · Quarto · Shiny" → end card.

**Launch film** (cut to the voice-over):

1. The problem: self-ratings are generous.
2. Predict: set-up and self-rating from 0 to 10 for six of the twelve areas.
3. Prove: adaptive questions, a multi-step scenario, and an IRT estimate that sharpens with each answer.
4. Confidence stakes.
5. Reality check: predicted vs measured, the profile and radar, and a PDF for every skill category.
6. Interview mode and the team dashboard.
7. HTML · Quarto · Shiny (server-side grading and resume codes).
8. End card.

## Things to know before publishing

* **The voice-over is synthetic.** It was made offline with SVOX Pico, because no neural TTS or voice models
  could be downloaded while this was built. It is clear but noticeably robotic.
  If you rebuild on a Mac, the macOS voice is used instead, and a Premium or Enhanced voice is much better.
  For a public launch, have someone read `QuantSkill_launch_60s_script.txt` and save one file per sentence as
  `media/src/vo/s1.wav` … `s10.wav`. Then run `python3 dev/video/make.py`: the timing, cuts,
  music ducking and captions all adapt to the new recording. Setup is in `dev/video/README.md` (Quick start, macOS).
* **The music is original.** It was synthesised from scratch in `dev/video/music.py`, with no samples or loops,
  so there is nothing to license. You can swap in a licensed track by replacing the music WAVs and running `make.py mux`.
* The font is Inter (SIL Open Font License).
* To change the wording, the order or the pacing, edit `dev/video/stage/teaser.js` / `launch.js` and rebuild.
  See `dev/video/README.md`.
