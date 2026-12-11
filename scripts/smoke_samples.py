"""
smoke_samples.py

Write two synthetic samples into a folder -- a kick one-shot and a
120 BPM drum loop -- for a smoke test of the analysis engine:

    python scripts/smoke_samples.py /tmp/smoke
    python src/main.py --selftest /tmp/smoke

CI runs the same against the packaged app. Standard library only, so it
needs nothing installed.
"""

import math
import os
import struct
import sys
import wave

RATE = 44100


def kick(seconds=0.4):
    """A pitch-swept sine with a fast decay."""
    frames = []
    phase = 0.0
    for i in range(int(seconds * RATE)):
        t = i / RATE
        phase += 2 * math.pi * (50 + 120 * math.exp(-t * 30)) / RATE
        frames.append(math.sin(phase) * math.exp(-t * 9))
    return frames


def loop(bpm=120, bars=2):
    """Four kicks to the bar, for a whole number of bars."""
    beat = int(RATE * 60 / bpm)
    hit = kick()
    frames = [0.0] * (beat * 4 * bars)
    for start in range(0, len(frames), beat):
        for i, value in enumerate(hit[:beat]):
            frames[start + i] += value
    return frames


def write(path, frames):
    with wave.open(path, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(b''.join(
            struct.pack('<h', int(max(-1.0, min(1.0, v)) * 30000)) for v in frames))


if __name__ == '__main__':
    folder = sys.argv[1] if len(sys.argv) > 1 else 'smoke-samples'
    os.makedirs(folder, exist_ok=True)
    write(os.path.join(folder, 'Smoke_Kick_01.wav'), kick())
    write(os.path.join(folder, 'Smoke_Drum_Loop_120bpm.wav'), loop())
    print(f'Wrote 2 samples to {folder}')
