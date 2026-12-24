import sys
from pathlib import Path

import numpy as np
import soundfile

ROOT = Path(__file__).resolve().parent.parent
RATE, BEAT = 48000, 0.6
rng = np.random.default_rng(3)
voice, rate = soundfile.read(sys.argv[1])
assert rate == RATE
lead = int(1.2 * RATE)
length = lead + len(voice) + int(1.4 * RATE)
music = np.zeros((length, 2))


def add(start, tone, pan=0.0):
    at = int(start * RATE)
    tone = tone[: max(0, length - at)]
    music[at : at + len(tone), 0] += tone * (1 - pan)
    music[at : at + len(tone), 1] += tone * (1 + pan)


def note(midi, seconds, partials, decay, attack=0.005):
    t = np.arange(int(seconds * RATE)) / RATE
    f = 440 * 2 ** ((midi - 69) / 12)
    wave = sum(np.sin(2 * np.pi * f * k * t) / k**1.6 for k in range(1, partials + 1))
    return wave * np.exp(-t * decay) * np.minimum(1, t / attack) * np.minimum(1, (seconds - t) / 0.05)


chords = [(57, 60, 64, 67), (53, 57, 60, 64), (48, 55, 60, 64), (55, 59, 62, 67)]
for beat in range(int(length / RATE / BEAT) + 1):
    chord = chords[beat // 4 % 4]
    at = beat * BEAT
    if beat % 4 == 0:
        for i, n in enumerate(chord):
            add(at, 0.035 * note(n, 4 * BEAT, 6, 0.3, 0.12), (-0.5, 0.4, -0.3, 0.6)[i])
        add(at, 0.13 * note(chord[0] - 24, 3.6 * BEAT, 4, 0.9))
    for half in (0, 1):
        n = chord[(beat * 2 + half) * 3 % 4] + 12
        add(at + half * BEAT / 2, 0.075 * note(n, 0.9, 3, 5), 0.35 if half else -0.35)
    t = np.arange(int(0.22 * RATE)) / RATE
    if beat % 2 == 0:
        add(at, 0.28 * np.sin(2 * np.pi * (48 * t + 6 * (1 - np.exp(-t * 30)))) * np.exp(-t * 16))
    add(at + BEAT / 2, 0.025 * np.diff(rng.standard_normal(len(t) + 1)) * np.exp(-t * 45), 0.2)

speech = np.zeros(length)
speech[lead : lead + len(voice)] = voice
music *= np.sqrt((voice**2).mean() / (music**2).mean()) * 10 ** (-3 / 20)
fade = np.minimum(1, np.minimum(np.arange(length), np.arange(length)[::-1]) / (0.4 * RATE))[:, None]
mix = music * fade + speech[:, None]
scale = 0.85 / np.abs(mix).max()
soundfile.write(ROOT / "site/assets/demo.wav", mix * scale, RATE)
soundfile.write(ROOT / "tests/media/music.wav", music * fade * scale, RATE)
soundfile.write(ROOT / "tests/media/voice.wav", speech * scale, RATE)
