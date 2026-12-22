"""Семпли лабораторії біту з FluidR3 GM (Frank Wen, ліцензія MIT): один mp3 на інструмент, ноти йдуть рівними
слотами. Запуск: apt install fluidsynth fluid-soundfont-gm; pip install mido numpy; python3 scripts/lab-samples.py
Результат — apps/web/public/lab/*.mp3 і apps/web/src/lab/samples.json."""
import json, os, subprocess, tempfile, wave
import mido, numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "apps", "web")
OUT = os.path.join(ROOT, "public", "lab")
SF = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
SR = 44100
r = lambda a, b, s: list(range(a, b + 1, s))
# ім'я: (програма GM, ноти, слот у секундах, сила)
INST = {
    "piano": (0, r(36, 84, 5), 2.0, 96), "honky": (3, r(48, 84, 5), 1.6, 100), "epiano": (4, r(43, 79, 5), 2.2, 84),
    "organ": (17, r(48, 84, 6), 1.8, 100), "accordion": (21, r(55, 84, 5), 1.6, 100), "harmonica": (22, r(60, 84, 4), 1.8, 105),
    "nylon": (24, r(45, 77, 4), 1.8, 92), "steel": (25, r(40, 76, 5), 1.8, 100), "jazzgtr": (26, r(45, 75, 5), 1.6, 95),
    "clean": (27, r(45, 77, 5), 1.6, 105), "muted": (28, r(45, 77, 5), 0.6, 110), "overdrive": (29, r(40, 76, 4), 2.2, 105),
    "distortion": (30, r(38, 74, 4), 2.6, 110), "upright": (32, r(28, 52, 4), 1.4, 110), "finger": (33, r(28, 52, 4), 1.4, 108),
    "pick": (34, r(28, 52, 4), 1.2, 112), "slap": (36, r(28, 52, 4), 0.9, 112), "strings": (48, r(48, 84, 6), 2.6, 100),
    "choir": (52, r(48, 78, 6), 2.6, 100), "trumpet": (56, r(58, 82, 4), 1.4, 108), "trombone": (57, r(46, 66, 4), 1.4, 108),
    "brass": (61, r(50, 82, 4), 1.2, 112), "alto": (65, r(56, 80, 4), 1.4, 105), "tenor": (66, r(50, 74, 4), 1.4, 105),
    "clarinet": (71, r(58, 82, 6), 1.4, 100), "flute": (73, r(65, 89, 6), 1.4, 100), "fiddle": (110, r(60, 88, 4), 1.4, 108),
    "dulcimer": (15, r(57, 84, 6), 1.2, 105), "banjo": (105, r(50, 78, 4), 1.0, 108), "marimba": (12, r(55, 79, 6), 0.8, 105),
}
DRUM = {"kick": 36, "rim": 37, "snare": 38, "clap": 39, "hat": 42, "openhat": 46, "ride": 51, "bell": 53, "crash": 49,
        "tomlo": 43, "tommid": 47, "tomhi": 50, "tamb": 54, "cowbell": 56, "bongo": 60, "conga": 63, "tumba": 64,
        "timbale": 65, "shaker": 70, "claves": 75, "guiro": 73}
LEN = {"crash": 2.4, "ride": 1.5, "bell": 1.5, "openhat": 0.7}
KITS = {"standard": (0, None), "room": (8, None), "power": (16, None), "jazz": (32, None), "brush": (40, None)}
CORE = ["kick", "rim", "snare", "hat", "openhat", "ride", "bell", "crash", "tomlo", "tommid", "tomhi"]

def render(events, channel, program, total):
    """events: (час, нота, сила, тривалість) → моно float32."""
    mid = mido.MidiFile(ticks_per_beat=1000)
    tr = mido.MidiTrack(); mid.tracks.append(tr)
    tr.append(mido.MetaMessage("set_tempo", tempo=1_000_000))
    tr.append(mido.Message("program_change", channel=channel, program=program))
    msgs = []
    for t, n, v, d in events:
        msgs += [(t, 1, mido.Message("note_on", channel=channel, note=n, velocity=v)),
                 (t + d, 0, mido.Message("note_off", channel=channel, note=n))]
    now = 0
    for t, _, m in sorted(msgs, key=lambda x: (x[0], x[1])):
        tick = round(t * 1000); tr.append(m.copy(time=tick - now)); now = tick
    tr.append(mido.MetaMessage("end_of_track", time=max(0, round(total * 1000) - now)))
    with tempfile.TemporaryDirectory() as d:
        mid.save(f"{d}/a.mid")
        subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.6", "-R", "0", "-C", "0", "-r", str(SR), "-F", f"{d}/a.wav", SF, f"{d}/a.mid"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with wave.open(f"{d}/a.wav") as w:
            x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    x = x.reshape(-1, 2).mean(1)
    need = int(total * SR)
    return np.pad(x, (0, max(0, need - len(x))))[:need]

def save(name, x, rate):
    x = np.clip(x, -1, 1)
    with tempfile.TemporaryDirectory() as d:
        with wave.open(f"{d}/a.wav", "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32000).astype(np.int16).tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{d}/a.wav", "-c:a", "libmp3lame", "-b:a", rate, f"{OUT}/{name}.mp3"], check=True)

def fade(seg):
    n = min(len(seg), int(0.05 * SR)); seg[-n:] *= np.linspace(1, 0, n); return seg

os.makedirs(OUT, exist_ok=True)
index = {"inst": {}, "kit": {}}
for name, (prog, notes, slot, vel) in INST.items():
    gap = slot + 0.8
    x = render([(0.1 + i * gap, n, vel, slot) for i, n in enumerate(notes)], 0, prog, 0.1 + gap * len(notes))
    segs = [fade(x[int((0.1 + i * gap) * SR): int((0.1 + i * gap) * SR) + int(slot * SR)].copy()) for i in range(len(notes))]
    # Рівна гучність між інструментами й нотами: RMS перших 0.4 с.
    segs = [s * (0.12 / max(1e-4, np.sqrt(np.mean(s[: int(0.4 * SR)] ** 2)))) for s in segs]
    peak = max(np.abs(s).max() for s in segs)
    if peak > 0.98: segs = [s * 0.98 / peak for s in segs]
    save(name, np.concatenate(segs), "64k")
    index["inst"][name] = {"notes": notes, "slot": slot, "gain": round(float(max(1, peak / 0.98)), 3)}
for name, (prog, _) in KITS.items():
    pieces = CORE; t = 0; ev = []; pos = {}
    for p in pieces:
        d = LEN.get(p, 0.5); ev.append((0.1 + t, DRUM[p], 112, 0.3)); pos[p] = (t, d); t += d + (1.5 if d > 1 else 0.8)
    x = render(ev, 9, prog, t + 0.2); segs = []; at = 0; idx = {}
    for p in pieces:
        s = fade(x[int((0.1 + pos[p][0]) * SR): int((0.1 + pos[p][0] + pos[p][1]) * SR)].copy())
        segs.append(s * 0.95 / max(1e-4, np.abs(s).max())); idx[p] = [round(at, 4), pos[p][1]]; at += len(s) / SR
    save("kit-" + name, np.concatenate(segs), "96k"); index["kit"][name] = idx
pieces = ["clap", "tamb", "cowbell", "bongo", "conga", "tumba", "timbale", "shaker", "claves", "guiro"]
x = render([(0.1 + i * 1.2, DRUM[p], 112, 0.3) for i, p in enumerate(pieces)], 9, 0, 1.2 * len(pieces) + 0.2)
segs = [fade(x[int((0.1 + i * 1.2) * SR): int((0.6 + i * 1.2) * SR)].copy()) for i in range(len(pieces))]
save("kit-perc", np.concatenate([s * 0.95 / max(1e-4, np.abs(s).max()) for s in segs]), "96k")
index["kit"]["perc"] = {p: [round(i * 0.5, 4), 0.5] for i, p in enumerate(pieces)}
json.dump(index, open(os.path.join(ROOT, "src", "lab", "samples.json"), "w"), separators=(",", ":"))
