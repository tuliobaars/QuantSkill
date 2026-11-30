"""Build both promo videos end to end.

    python3 dev/video/make.py doctor             # check the tools first (prints install commands)
    python3 dev/video/make.py                    # everything (reuses recorded shots if present)
    python3 dev/video/make.py --only teaser      # just the teaser (no voice-over needed)
    python3 dev/video/make.py --voice say        # force a voice: auto | human | say | pico
    python3 dev/video/make.py --say-voice "Ava (Premium)"
    python3 dev/video/make.py --reshoot          # re-record the app footage too
    python3 dev/video/make.py mux                # only re-mix audio / captions / posters

Outputs (media/):
  QuantSkill_teaser_30s.mp4           30 s, music only
  QuantSkill_launch_60s.mp4           60 s, voice-over + music
  QuantSkill_launch_60s_captions.mp4  same, captions burned in
  QuantSkill_launch_60s.srt           captions
  *_poster.png                        poster frames
"""
import argparse, importlib, json, os, shutil, subprocess, sys, wave

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
BUILD = os.environ.setdefault("QS_VIDEO_BUILD", "/tmp/qsvideo")
MEDIA = os.environ.get("QS_MEDIA_DIR", os.path.join(ROOT, "media"))
SR = 48000
PY = sys.executable


# ------------------------------------------------------------------ doctor
def doctor(need_voice=True, quiet=False):
    """check every dependency; return a list of problems (each with the fix)"""
    probs, notes = [], []
    need = ["dev/video/stage/stage.js", "dev/video/stage/stage.css", "dev/video/stage/teaser.js", "dev/video/stage/launch.js",
            "dev/video/vo_script.json", "dev/video/assets/shiny_init.json", "inst/html/quantskill.html",
            "inst/app/www/quantskill.js", "inst/app/www/quantskill.css", "inst/extdata/question_bank.json", "dev/simulate/cohort.py"]
    gone = [f for f in need if not os.path.exists(os.path.join(ROOT, f))]
    if gone: probs.append("project files missing (re-extract the full zip): " + ", ".join(gone))
    from fonts import inter_woff2
    if not inter_woff2(): notes.append("Inter font missing (dev/video/stage/inter.woff2.b64): system fonts will be used")
    if sys.version_info < (3, 9): probs.append("Python >= 3.9 needed (this is %s)" % sys.version.split()[0])
    pip = "%s -m pip install" % os.path.basename(sys.executable)
    for mod, pkg in (("numpy", "numpy"), ("scipy", "scipy"), ("PIL", "pillow"), ("playwright", "playwright"), ("fontTools", "fonttools"), ("brotli", "brotli")):
        try: importlib.import_module(mod)
        except ImportError: probs.append("Python package '%s' missing:   %s %s" % (pkg, pip, pkg))
    try:
        from importlib.metadata import version
        v = tuple(int(x) for x in version("playwright").split(".")[:2])
        if v < (1, 45): probs.append("playwright >= 1.45 needed (clock API), found %s:   %s -U playwright" % (".".join(map(str, v)), pip))
        else:
            from playwright.sync_api import sync_playwright
            try:
                with sync_playwright() as p: p.chromium.launch().close()
            except Exception as e:  # noqa: BLE001
                probs.append("Playwright's Chromium is not installed:   %s -m playwright install chromium   (%s)" % (os.path.basename(sys.executable), str(e).splitlines()[0][:80]))
    except Exception:  # noqa: BLE001
        pass
    import ff as FF
    if not (os.environ.get("FFMPEG") or shutil.which("ffmpeg")): probs.append("ffmpeg missing:   brew install ffmpeg   (or set FFMPEG=/path/to/ffmpeg)")
    else:
        if not (FF.has_encoder("libx264") or FF.has_encoder("h264_videotoolbox") or FF.has_encoder("libopenh264")):
            probs.append("ffmpeg (%s) has no H.264 encoder:   brew install ffmpeg   and make sure it comes first on PATH (conda's ffmpeg may shadow it)" % FF.ffmpeg())
        elif not FF.has_encoder("libx264"): notes.append("ffmpeg has no libx264; using %s instead" % ("h264_videotoolbox" if FF.has_encoder("h264_videotoolbox") else "libopenh264"))
        notes.append("ffmpeg: %s" % FF.ffmpeg())
        if not FF.has_filter("ass"):
            hb = next((p for p in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg") if os.path.exists(p) and p != FF.ffmpeg()), None)
            notes.append("this ffmpeg has no libass, so the captioned film is skipped (the .srt is still written)."
                         + (" Homebrew's has it: FFMPEG=%s python3 dev/video/make.py mux" % hb if hb else " brew install ffmpeg, then FFMPEG=$(brew --prefix)/bin/ffmpeg python3 dev/video/make.py mux"))
        if not FF.has_filter("loudnorm"): probs.append("ffmpeg without the loudnorm filter: install a full build (brew install ffmpeg)")
    if not shutil.which("pdftoppm"):
        try: importlib.import_module("pypdfium2")
        except ImportError: probs.append("PDF page rendering needs poppler or pypdfium2:   brew install poppler   or   %s pypdfium2" % pip)
    if need_voice:
        import vo
        try:
            k = vo.choose_voice(os.environ.get("QS_VOICE", "auto")); notes.append("voice-over: %s" % k)
        except SystemExit as e:
            probs.append(str(e))
    try:
        import shots; shots.shiny_init()
    except SystemExit as e: probs.append(str(e))
    free = shutil.disk_usage(os.path.dirname(BUILD.rstrip("/")) or "/").free / 1e9
    if free < 6: notes.append("only %.1f GB free for %s (frames need ~4 GB); set QS_VIDEO_BUILD elsewhere" % (free, BUILD))
    if not quiet:
        for n in notes: print("  note:", n)
        for p in probs: print("  MISSING:", p)
        print("doctor: %s" % ("all good" if not probs else "%d problem(s)" % len(probs)))
    return probs


def sh(*cmd):
    print("$", " ".join(cmd)); subprocess.run(cmd, check=True)


def read_wav(p):
    w = wave.open(p); ch = w.getnchannels(); sr = w.getframerate()
    a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
    a = a.reshape(-1, ch).T
    assert sr == SR, p
    return a if ch == 2 else np.vstack([a[0], a[0]])


def write_wav(p, x):
    w = wave.open(p, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(x, -1, 1).T * 32767).astype(np.int16).tobytes()); w.close()


import numpy as np  # noqa: E402
import ff as FF  # noqa: E402


def fmt_t(t, sep=","):
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return "%02d:%02d:%06.3f" % (h, m, s) if sep == "." else ("%02d:%02d:%02d,%03d" % (h, m, int(s), round((s - int(s)) * 1000)))


def captions(timing):
    srt, ass = [], []
    for i, s in enumerate(timing["segments"], 1):
        a, b = s["start"] - 0.05, s["end"] + 0.25
        srt.append("%d\n%s --> %s\n%s\n" % (i, fmt_t(a), fmt_t(b), s["caption"]))
        ass_t = lambda t: "%d:%02d:%05.2f" % (int(t // 3600), int(t % 3600 // 60), t % 60)
        txt = s["caption"]
        if len(txt) > 62:  # two balanced lines
            words = txt.split(); best = None
            for k in range(1, len(words)):
                l1, l2 = " ".join(words[:k]), " ".join(words[k:])
                d = abs(len(l1) - len(l2))
                if best is None or d < best[0]: best = (d, l1, l2)
            txt = best[1] + "\\N" + best[2]
        ass.append("Dialogue: 0,%s,%s,Cap,,0,0,0,,%s" % (ass_t(a), ass_t(b), txt))
    head = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Inter,40,&H00FFFFFF,&H00FFFFFF,&H64141414,&H64141414,0,0,0,0,100,100,0,0,3,14,0,2,200,200,46,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    return "\n".join(srt), head + "\n".join(ass) + "\n"


def ensure_font():
    p = os.path.join(BUILD, "fonts", "Inter-SemiBold.ttf")
    if os.path.exists(p): return os.path.dirname(p)
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    os.makedirs(os.path.dirname(p), exist_ok=True)
    import io
    from fonts import inter_woff2
    data = inter_woff2()
    if not data: return None
    f = TTFont(io.BytesIO(data)); f.flavor = None
    instancer.instantiateVariableFont(f, {"wght": 600}).save(p)
    return os.path.dirname(p)


def mux(which=("teaser", "launch")):
    os.makedirs(MEDIA, exist_ok=True)
    R = os.path.join(BUILD, "render"); A = os.path.join(BUILD, "audio")
    if "teaser" in which: mux_teaser(R, A)
    if "launch" in which: mux_launch(R, A)


def poster(name, t):
    sh(FF.ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", os.path.join(MEDIA, name + ".mp4"), "-frames:v", "1", os.path.join(MEDIA, name + "_poster.png"))


def mux_teaser(R, A):
    # ---- teaser: music only, -14 LUFS
    sh(FF.ffmpeg(), "-y", "-loglevel", "error", "-i", os.path.join(R, "teaser_video.mp4"), "-i", os.path.join(A, "teaser_music.wav"),
       "-filter_complex", "[1:a]loudnorm=I=-14:TP=-1.0:LRA=9[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
       "-t", "30", "-movflags", "+faststart", os.path.join(MEDIA, "QuantSkill_teaser_30s.mp4"))
    poster("QuantSkill_teaser_30s", 5.6)


def mux_launch(R, A):
    # ---- launch: VO + ducked music, -16 LUFS
    timing = json.load(open(os.path.join(BUILD, "vo", "timing.json")))
    music = read_wav(os.path.join(A, "launch_music.wav"))
    n = int(60 * SR); mus = np.zeros((2, n)); mus[:, :min(n, music.shape[1])] = music[:, :n]
    seg = {s["id"]: s for s in timing["segments"]}
    rms = lambda a: np.sqrt(np.mean(a ** 2)) + 1e-12
    # music level: the (ducked) bed under the voice sits ~17 dB below the speech
    vo_db = -19.0                                   # vo.py normalises speech to -19 dBFS RMS
    bed = [mus[:, int(s["start"] * SR):int(s["end"] * SR)] for s in timing["segments"] if s["start"] >= seg["s3"]["start"]]
    bed_db = 20 * np.log10(np.median([rms(x) for x in bed]))
    g = 10 ** ((vo_db - 17 - bed_db) / 20)
    # shape: a little more piano before the beat comes in, and a lift for the end card
    t = np.arange(n) / SR
    lift_db = np.where(t < seg["s3"]["start"], 5.0, 0.0)
    t_end = seg["s10"]["end"] + 0.15
    lift_db = lift_db + 9.0 * np.clip((t - t_end) / 0.8, 0, 1)
    k = int(0.25 * SR); win = np.hanning(2 * k); win /= win.sum()
    from scipy.signal import fftconvolve
    lift_db = fftconvolve(np.pad(lift_db, k, mode="edge"), win, mode="same")[k:-k]
    mix = mus * g * 10 ** (lift_db / 20)
    for s in timing["segments"]:
        w = wave.open(os.path.join(BUILD, "vo", s["id"] + ".wav")); v = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
        i = int(s["start"] * SR); v = v[: n - i]
        mix[0, i:i + len(v)] += v * 1.0; mix[1, i:i + len(v)] += v * 1.0
    mix /= max(1.0, np.max(np.abs(mix)) / 0.95)
    print("launch mix: music gain %.2f (bed %.1f dBFS -> %.1f dBFS under the voice)" % (g, bed_db, bed_db + 20 * np.log10(g)))
    write_wav(os.path.join(A, "launch_mix.wav"), mix)
    out = os.path.join(MEDIA, "QuantSkill_launch_60s.mp4")
    sh(FF.ffmpeg(), "-y", "-loglevel", "error", "-i", os.path.join(R, "launch_video.mp4"), "-i", os.path.join(A, "launch_mix.wav"),
       "-filter_complex", "[1:a]loudnorm=I=-16:TP=-1.0:LRA=11[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
       "-t", "60", "-movflags", "+faststart", out)
    srt, ass = captions(timing)
    open(os.path.join(MEDIA, "QuantSkill_launch_60s.srt"), "w").write(srt)
    ass_p = os.path.join(BUILD, "launch.ass"); open(ass_p, "w").write(ass)
    if FF.has_filter("ass"):
        fonts = ensure_font()
        esc = lambda p: "'" + p + "'"                      # quoted: spaces in paths are fine
        vf = "ass=filename=%s" % esc(ass_p) + (":fontsdir=%s" % esc(fonts) if fonts else "")
        sh(*([FF.ffmpeg(), "-y", "-loglevel", "error", "-i", out, "-vf", vf]
             + FF.h264(17) + ["-c:a", "copy", "-movflags", "+faststart", os.path.join(MEDIA, "QuantSkill_launch_60s_captions.mp4")]))
    else:
        print("  (ffmpeg has no libass: skipped the captioned version; the .srt is written)")
    poster("QuantSkill_launch_60s", 57.5)
    shutil.copy(os.path.join(HERE, "vo_script.json"), os.path.join(BUILD, "vo_script.json"))
    with open(os.path.join(MEDIA, "QuantSkill_launch_60s_script.txt"), "w") as f:
        f.write("QuantSkill launch film: voice-over script (%s)\n\n" % timing["voice"])
        for s in timing["segments"]: f.write("[%05.2f-%05.2f]  %s\n" % (s["start"], s["end"], s["caption"]))


def main():
    ap = argparse.ArgumentParser(description="Build the QuantSkill promo videos")
    ap.add_argument("step", nargs="?", choices=["all", "doctor", "mux"], default="all")
    ap.add_argument("--only", choices=["teaser", "launch"], help="build just one of the two videos")
    ap.add_argument("--voice", choices=["auto", "human", "say", "pico"], default=os.environ.get("QS_VOICE", "auto"))
    ap.add_argument("--say-voice", default=os.environ.get("QS_SAY_VOICE"), help='macOS voice, e.g. "Ava (Premium)" (see: say -v "?")')
    ap.add_argument("--reshoot", action="store_true", help="re-record the app footage")
    a = ap.parse_args()
    os.environ["QS_VOICE"] = a.voice
    if a.say_voice: os.environ["QS_SAY_VOICE"] = a.say_voice
    which = [a.only] if a.only else ["teaser", "launch"]
    print("build folder:", BUILD)
    if a.step == "doctor":
        sys.exit(1 if doctor(need_voice="launch" in which) else 0)
    if a.step == "all":
        if doctor(need_voice="launch" in which):
            sys.exit("\nFix the problems above, then run again (python3 dev/video/make.py doctor re-checks).")
        if "launch" in which:
            vo_args = ["--voice", a.voice] + (["--say-voice", a.say_voice] if a.say_voice else [])
            sh(PY, os.path.join(HERE, "vo.py"), *vo_args)
        import shots
        todo = list(shots.GROUPS) if a.reshoot else shots.missing_groups()
        if todo:
            print("recording app footage:", ", ".join(todo))
            sh(PY, os.path.join(HERE, "shots.py"), *todo)
        else:
            print("reusing recorded footage in", os.path.join(BUILD, "shots"), "(--reshoot to record again)")
        for w in which:                                         # render also writes the cut list used for UI click sounds
            sh(PY, os.path.join(HERE, "render.py"), w)
        for w in which:
            sh(PY, os.path.join(HERE, "music.py"), w)
    mux(which)
    print("\ndone: videos are in", MEDIA)


if __name__ == "__main__":
    main()
