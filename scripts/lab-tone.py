"""Тембр еталонів лабораторії: порівнює спектр рендерів (<wav>/<жанр>.wav) з уривками справжніх пісень
(<songs>/<жанр>/*.mp3) і оновлює apps/web/src/lab/tone.json. Уривки в репозиторій не потрапляють — лише числа.
python3 scripts/lab-tone.py <wav> <songs>"""
import glob, json, os, subprocess, sys
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "apps", "web", "src", "lab", "tone.json")
EDGES = [32, 64, 127, 250, 495, 990, 1980, 3960, 7920, 15000]

def load(path):
    raw = subprocess.run(["ffmpeg", "-loglevel", "quiet", "-i", path, "-ac", "1", "-ar", "44100", "-f", "f32le", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.float32)

def bands(x):
    n = 4096; f = np.fft.rfftfreq(n, 1 / 44100); w = np.hanning(n)
    p = np.mean([np.abs(np.fft.rfft(x[i:i + n] * w)) ** 2 for i in range(0, len(x) - n, n)], axis=0)
    v = np.array([10 * np.log10(p[(f >= a) & (f < b)].sum() + 1e-9) for a, b in zip(EDGES, EDGES[1:])])
    return v - 10 * np.log10(np.sum(10 ** (v / 10)))

table = json.load(open(OUT))
worst = []
for path in sorted(glob.glob(f"{sys.argv[1]}/*.wav")):
    genre = os.path.basename(path)[:-4]
    songs = glob.glob(f"{sys.argv[2]}/{genre}/*.mp3")
    if not songs: continue
    diff = np.mean([bands(load(s)) for s in songs], axis=0) - bands(load(path))
    now = np.array(table.get(genre, [0] * 9))
    table[genre] = [round(float(x), 1) for x in np.clip(now + 0.7 * diff, -12, 9)]
    worst.append((np.abs(diff).mean(), genre))
json.dump(table, open(OUT, "w"), separators=(",", ":"))
print("середнє відхилення, дБ:", round(float(np.mean([w for w, _ in worst])), 2), sorted(worst)[-4:])
