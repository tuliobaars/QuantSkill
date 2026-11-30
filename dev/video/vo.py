"""Voice-over for the launch video: one clip per sentence of vo_script.json.

    python3 dev/video/vo.py [--voice auto|human|say|pico] [--say-voice NAME]

Voices, in the order `auto` tries them:
  human  recordings in media/src/vo/s1.wav ... s10.wav (.wav/.aif/.aiff/.m4a/.mp3, any rate)
  say    macOS built-in speech (`say`). Picks the best installed English voice
         (Premium/Enhanced/Siri voices if you have downloaded them, else Samantha).
  pico   SVOX Pico (`pip install ttspico`, lang files via PICO_LANG_DIR). Linux fallback.
Synthetic voices are sped up automatically if the script would run past ~56 s.

Writes $QS_VIDEO_BUILD/vo/<id>.wav (48 kHz mono) and vo/timing.json
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, wave, glob
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
BUILD = os.environ.get("QS_VIDEO_BUILD", "/tmp/qsvideo")
OUT = os.path.join(BUILD, "vo")
SR = 48000
PICO_LANG = os.environ.get("PICO_LANG_DIR", "/tmp/pico/ttspico-0.3.2/picopi/pico/lang/")
MAX_END = 56.0          # the end card needs the last line to finish by ~56 s
HUMAN_EXT = (".wav", ".aif", ".aiff", ".m4a", ".mp3", ".flac")
HUMAN = os.path.join(ROOT, "media", "src", "vo")

# gap after each sentence (s); longer pauses at section breaks
GAPS = {"s1": 0.35, "s2": 0.55, "s3": 0.75, "s4": 0.45, "s5": 0.35, "s6": 0.6, "s7": 0.55, "s8": 0.45, "s9": 0.8, "s10": 0}
START = 1.0


def read_wav(p):
    w = wave.open(p); sr = w.getframerate(); ch = w.getnchannels(); sw = w.getsampwidth()
    a = np.frombuffer(w.readframes(w.getnframes()), {2: np.int16, 4: np.int32}[sw]).astype(np.float64)
    a /= {2: 32768.0, 4: 2147483648.0}[sw]
    if ch > 1: a = a.reshape(-1, ch).mean(1)
    return a, sr


def decode(path):
    """any audio file -> (mono float64, 48000) via ffmpeg (handles 24-bit, m4a, aiff...)"""
    if not shutil.which("ffmpeg"): raise SystemExit("ffmpeg is required (brew install ffmpeg)")
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float64) / 32768.0, SR


def human_file(sid):
    for ext in HUMAN_EXT:
        p = os.path.join(HUMAN, sid + ext)
        if os.path.exists(p): return p
    return None


# ---- macOS `say`
SAY_PREFS = ["Ava (Premium)", "Zoe (Premium)", "Evan (Premium)", "Serena (Premium)", "Jamie (Premium)", "Ava (Enhanced)", "Zoe (Enhanced)",
             "Evan (Enhanced)", "Serena (Enhanced)", "Allison (Enhanced)", "Samantha (Enhanced)", "Daniel (Enhanced)", "Karen (Enhanced)",
             "Samantha", "Daniel", "Karen", "Moira", "Alex"]


def say_voices():
    out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True).stdout
    voices = []
    for line in out.splitlines():
        m = re.match(r"^(.+?)\s{2,}([a-z]{2}[_-][A-Z]{2})\s", line)
        if m: voices.append((m.group(1).strip(), m.group(2)))
    return voices


def pick_say_voice(wanted=None):
    vs = say_voices(); names = [v[0] for v in vs]
    if wanted:
        if wanted not in names: raise SystemExit("say voice %r not installed. English voices: %s" % (wanted, ", ".join(n for n, l in vs if l.startswith("en"))))
        return wanted
    for p in SAY_PREFS:
        if p in names: return p
    en = [n for n, l in vs if l.startswith("en")]
    return en[0] if en else None


def say(text, voice, rate):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "vo.aiff")
        subprocess.run(["say", "-v", voice, "-r", str(int(rate)), "-o", p, text], check=True)
        return decode(p)


def pico_ok():
    try:
        import ttspico  # noqa: F401
        return os.path.isdir(PICO_LANG)
    except ImportError:
        return False


def pico(text, lang="en-GB", rate=106, pitch=100):
    import ttspico
    e = ttspico.TtsEngine(lang, lang_dir=PICO_LANG)
    e.rate = rate; e.pitch = pitch
    buf = bytearray()
    e.speak(text, lambda fmt, audio, fin: buf.extend(audio))
    return np.frombuffer(bytes(buf), np.int16).astype(np.float64) / 32768.0, 16000


def trim(a, sr, thr=0.012, pad=0.04):
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx): return a
    i0 = max(0, idx[0] - int(pad * sr)); i1 = min(len(a), idx[-1] + int(pad * 2 * sr))
    return a[i0:i1]


def peaking(f0, gain_db, q, sr):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f0 / sr; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return np.array(b) / a[0], np.array(a) / a[0]


def shelf(f0, gain_db, sr, high=True):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f0 / sr; al = np.sin(w) / 2 * np.sqrt(2); c = np.cos(w)
    if high:
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
    else:
        b = [A * ((A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al]
    return np.array(b) / a[0], np.array(a) / a[0]


def compress(x, sr, thr_db=-20, ratio=2.6, att=0.004, rel=0.08):
    env = np.abs(x); out = np.empty_like(x); g = 0.0
    a_att = np.exp(-1 / (att * sr)); a_rel = np.exp(-1 / (rel * sr))
    lvl = 0.0
    for i in range(len(x)):  # simple peak follower (speech clips are short)
        e = env[i]
        lvl = a_att * lvl + (1 - a_att) * e if e > lvl else a_rel * lvl + (1 - a_rel) * e
        db = 20 * np.log10(lvl + 1e-9)
        gr = 0 if db < thr_db else (db - thr_db) * (1 - 1 / ratio)
        out[i] = x[i] * 10 ** (-gr / 20)
    return out


def room(x, sr, seed=7, t60=0.35, wet=0.07):
    rng = np.random.default_rng(seed); n = int(t60 * sr)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = signal.lfilter(*signal.butter(2, 5000 / (sr / 2)), ir)
    ir[: int(0.012 * sr)] = 0; ir /= np.sqrt((ir ** 2).sum())
    return x + wet * signal.fftconvolve(x, ir)[: len(x)]


def polish(a, sr, synthetic=True):
    if sr != SR: a = signal.resample_poly(a, SR, sr)
    a = signal.sosfilt(signal.butter(2, 85, "hp", fs=SR, output="sos"), a)
    if synthetic:
        a = signal.lfilter(*peaking(250, -2.0, 1.0, SR), a)       # less boxy
        a = signal.lfilter(*peaking(3200, 3.0, 1.1, SR), a)       # presence
        # gentle exciter: fill the empty band above 8 kHz with harmonics of 3-7.5 kHz
        band = signal.sosfilt(signal.butter(4, [3000, 7500], "bp", fs=SR, output="sos"), a)
        air = signal.sosfilt(signal.butter(4, 8000, "hp", fs=SR, output="sos"), np.tanh(band * 6) / 6)
        a = a + 0.35 * air
    a = a / (np.max(np.abs(a)) + 1e-9) * 0.7
    a = compress(a, SR)
    a = room(a, SR) if synthetic else a
    return a


def rms_db(a):
    return 20 * np.log10(np.sqrt(np.mean(a[np.abs(a) > 0.02] ** 2)) + 1e-9)


def choose_voice(kind):
    script = json.load(open(os.path.join(HERE, "vo_script.json")))
    has_human = all(human_file(x["id"]) for x in script)
    if kind == "human" or (kind == "auto" and has_human):
        if not has_human:
            missing = [x["id"] for x in script if not human_file(x["id"])]
            raise SystemExit("Missing recordings in %s: %s" % (HUMAN, ", ".join(missing)))
        return "human"
    if kind == "say" or (kind == "auto" and sys.platform == "darwin" and shutil.which("say")):
        if not shutil.which("say"): raise SystemExit("`say` is only available on macOS")
        return "say"
    if kind == "pico" or (kind == "auto" and pico_ok()):
        if not pico_ok(): raise SystemExit("SVOX Pico not available: pip install ttspico and set PICO_LANG_DIR to its lang/ folder")
        return "pico"
    raise SystemExit("No voice available. Options:\n"
                     "  * record media/src/vo/s1.wav ... s10.wav (see media/QuantSkill_launch_60s_script.txt)\n"
                     "  * on macOS the built-in `say` is used automatically\n"
                     "  * pip install ttspico (+ PICO_LANG_DIR) on Linux\n"
                     "  * or build only the teaser: python3 dev/video/make.py --only teaser")


def synth(kind, script, say_voice=None, rate=None):
    clips = []
    for s in script:
        if kind == "human": a, sr = decode(human_file(s["id"]))
        elif kind == "say": a, sr = say(s.get("text_say") or s["caption"].replace("QuantSkill", "Quant Skill").replace(" — ", ", "), say_voice, rate)
        else: a, sr = pico(s["text"], rate=rate)
        a = trim(a, sr)
        a = polish(a, sr, synthetic=(kind == "pico"))
        a *= 10 ** ((-19 - rms_db(a)) / 20)                       # consistent speech level
        clips.append(np.clip(a, -0.98, 0.98))
    return clips


def layout(script, clips):
    t = START; timing = []
    for s, a in zip(script, clips):
        d = len(a) / SR
        timing.append({"id": s["id"], "start": round(t, 3), "end": round(t + d, 3), "caption": s["caption"]})
        t += d + GAPS.get(s["id"], 0.45)
    return timing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default=os.environ.get("QS_VOICE", "auto"), choices=["auto", "human", "say", "pico"])
    ap.add_argument("--say-voice", default=os.environ.get("QS_SAY_VOICE"))
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    script = json.load(open(os.path.join(HERE, "vo_script.json")))
    kind = choose_voice(args.voice)
    label, say_voice = kind, None
    if kind == "say":
        say_voice = pick_say_voice(args.say_voice)
        if not say_voice: raise SystemExit("No English voice installed for `say` (System Settings > Accessibility > Spoken Content)")
        rate = 178
        label = "macOS say: %s (synthetic)" % say_voice
    elif kind == "pico":
        rate = 106; label = "SVOX Pico en-GB (synthetic, offline)"
    else:
        rate = None; label = "human"
    while True:
        clips = synth(kind, script, say_voice, rate)
        timing = layout(script, clips)
        if timing[-1]["end"] <= MAX_END or kind == "human" or rate >= (230 if kind == "say" else 130): break
        rate = int(rate * 1.06) + 1
        print("  voice-over ends at %.1fs, speeding up to rate %d" % (timing[-1]["end"], rate))
    if timing[-1]["end"] > MAX_END:
        print("WARNING: voice-over ends at %.1fs (the end card expects <= %.0fs). Trim the script or speak faster." % (timing[-1]["end"], MAX_END))
    for s, a in zip(script, clips):
        w = wave.open(os.path.join(OUT, s["id"] + ".wav"), "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes()); w.close()
    json.dump({"voice": label, "segments": timing, "end": timing[-1]["end"]}, open(os.path.join(OUT, "timing.json"), "w"), indent=1)
    print("VO:", label, "ends at %.2fs" % timing[-1]["end"])
    for x in timing: print("  %-4s %6.2f-%6.2f  %s" % (x["id"], x["start"], x["end"], x["caption"][:60]))


if __name__ == "__main__":
    main()
