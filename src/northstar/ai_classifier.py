"""
ai_classifier.py

Content-based instrument classification for files the filename
classifier could not identify, using Google's YAMNet audio tagger
(AudioSet, 521 classes) running locally through LiteRT.

The runtime and model load lazily, once per analysis worker process.
If the runtime or model is unavailable, classify() returns None and
files simply stay "Unknown" -- the app never depends on the AI path.
"""

import csv
import os

_MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models')
MODEL_PATH = os.path.join(_MODEL_DIR, 'yamnet.tflite')
CLASS_MAP_PATH = os.path.join(_MODEL_DIR, 'yamnet_class_map.csv')

# YAMNet consumes mono float32 at 16 kHz, one 15600-sample (0.975 s)
# window per inference.
SAMPLE_RATE = 16000
_WINDOW = 15600
_HOP = _WINDOW // 2
_MAX_WINDOWS = 20  # analyze at most ~10 s; plenty to identify a sample

# A mapped class must reach this mean score before we trust it; below
# this the file stays Unknown rather than risking a wrong label. The
# stakes are one misfiled sample, so the bar is deliberately low.
SCORE_THRESHOLD = 0.05

# How many of the top-scoring classes to scan for a mapped one. AudioSet
# umbrella classes ("Music", "Musical instrument") usually outrank the
# specific ones, so the specific class is rarely ranked first.
_TOP_CLASSES = 10

# AudioSet display_name -> (family, instrument). Only classes that map
# cleanly onto the folder taxonomy are listed; everything else (Music,
# Animal, Vehicle, ...) is deliberately ignored rather than guessed at.
AUDIOSET_TO_TAXONOMY = {
    'Bass drum': ('Drums', 'Kick'),
    # In a sample library, a "heartbeat" is a kick/sub thump, not a heart.
    'Heart sounds, heartbeat': ('Drums', 'Kick'),
    'Snare drum': ('Drums', 'Snare'),
    'Rimshot': ('Drums', 'Snare'),
    'Hi-hat': ('Drums', 'Hi-Hat'),
    'Cymbal': ('Drums', 'Cymbal'),
    'Drum kit': ('Drums', 'Drums'),
    'Drum machine': ('Drums', 'Drums'),
    'Drum': ('Drums', 'Drums'),
    'Drum roll': ('Drums', 'Drums'),
    'Clapping': ('Drums', 'Clap'),
    'Finger snapping': ('Drums', 'Snap'),
    'Timpani': ('Drums', 'Tom'),
    'Tabla': ('Drums', 'Percussion'),
    'Percussion': ('Drums', 'Percussion'),
    'Tambourine': ('Drums', 'Percussion'),
    'Maraca': ('Drums', 'Percussion'),
    'Wood block': ('Drums', 'Percussion'),
    'Cowbell': ('Drums', 'Percussion'),
    'Steelpan': ('Drums', 'Percussion'),
    'Bell': ('Drums', 'Percussion'),
    'Bass guitar': ('Bass', 'Bass'),
    'Double bass': ('Bass', 'Bass'),
    'Guitar': ('Guitar', 'Guitar'),
    'Acoustic guitar': ('Guitar', 'Guitar'),
    'Electric guitar': ('Guitar', 'Guitar'),
    'Steel guitar, slide guitar': ('Guitar', 'Guitar'),
    'Banjo': ('Guitar', 'Guitar'),
    'Ukulele': ('Guitar', 'Guitar'),
    'Mandolin': ('Guitar', 'Guitar'),
    'Sitar': ('Guitar', 'Guitar'),
    'Piano': ('Keys', 'Keys'),
    'Electric piano': ('Keys', 'Keys'),
    'Keyboard (musical)': ('Keys', 'Keys'),
    'Organ': ('Keys', 'Keys'),
    'Electronic organ': ('Keys', 'Keys'),
    'Hammond organ': ('Keys', 'Keys'),
    'Harpsichord': ('Keys', 'Keys'),
    'Marimba, xylophone': ('Keys', 'Keys'),
    'Glockenspiel': ('Keys', 'Keys'),
    'Vibraphone': ('Keys', 'Keys'),
    'Accordion': ('Keys', 'Keys'),
    'Synthesizer': ('Synth', 'Synth'),
    'Sampler': ('Synth', 'Synth'),
    'Theremin': ('Synth', 'Lead'),
    'Sine wave': ('Synth', 'Synth'),
    'Singing': ('Vocals', 'Vocal'),
    'Speech': ('Vocals', 'Vocal'),
    'Synthetic singing': ('Vocals', 'Vocal'),
    'Child singing': ('Vocals', 'Vocal'),
    'Choir': ('Vocals', 'Vocal'),
    'Rapping': ('Vocals', 'Vocal'),
    'Humming': ('Vocals', 'Vocal'),
    'Whistling': ('Vocals', 'Vocal'),
    'A capella': ('Vocals', 'Vocal'),
    'Violin, fiddle': ('Strings', 'Strings'),
    'Cello': ('Strings', 'Strings'),
    'Harp': ('Strings', 'Strings'),
    'Orchestra': ('Strings', 'Strings'),
    'Trumpet': ('Brass & Winds', 'Brass & Winds'),
    'Trombone': ('Brass & Winds', 'Brass & Winds'),
    'Brass instrument': ('Brass & Winds', 'Brass & Winds'),
    'French horn': ('Brass & Winds', 'Brass & Winds'),
    'Saxophone': ('Brass & Winds', 'Brass & Winds'),
    'Clarinet': ('Brass & Winds', 'Brass & Winds'),
    'Flute': ('Brass & Winds', 'Brass & Winds'),
    'Harmonica': ('Brass & Winds', 'Brass & Winds'),
    'Sound effect': ('FX', 'FX'),
    'Whoosh, swoosh, swish': ('FX', 'Riser'),
    'Boom': ('FX', 'Impact'),
    'Explosion': ('FX', 'Impact'),
    'Thunder': ('FX', 'Impact'),
    'Applause': ('FX', 'FX'),
    'Wind': ('FX', 'FX'),
    'Rain': ('FX', 'FX'),
    'White noise': ('FX', 'FX'),
    'Static': ('FX', 'FX'),
}

# Loaded once per process: (interpreter, class_names), or False when
# the runtime/model is unavailable on this machine.
_model = None


def _load():
    global _model
    if _model is None:
        try:
            from ai_edge_litert.interpreter import Interpreter
            interpreter = Interpreter(model_path=MODEL_PATH, num_threads=1)
            interpreter.allocate_tensors()
            with open(CLASS_MAP_PATH, newline='') as f:
                class_names = [row['display_name'] for row in csv.DictReader(f)]
            _model = (interpreter, class_names)
        except Exception:
            _model = False
    return _model


def classify(audio_16k):
    """
    Identify the instrument in a sample.

    Args:
        audio_16k: mono float32 waveform at 16 kHz, values in [-1, 1].

    Returns:
        tuple or None: (family, instrument), or None when the model is
        unavailable or not confident enough to name an instrument.
    """
    model = _load()
    if not model or audio_16k is None or not len(audio_16k):
        return None
    import numpy as np

    interpreter, class_names = model
    input_index = interpreter.get_input_details()[0]['index']
    output_index = interpreter.get_output_details()[0]['index']

    # Quiet samples score poorly; level does not change what the
    # instrument is, so normalize peaks before inference.
    audio = np.asarray(audio_16k, dtype=np.float32)
    peak = float(np.abs(audio).max())
    if peak > 1e-6:
        audio = audio * (0.95 / peak)

    if len(audio) < _WINDOW:
        audio = np.pad(audio, (0, _WINDOW - len(audio)))

    scores = []
    for start in range(0, len(audio) - _WINDOW + 1, _HOP):
        interpreter.set_tensor(input_index, audio[start:start + _WINDOW])
        interpreter.invoke()
        scores.append(interpreter.get_tensor(output_index).squeeze())
        if len(scores) >= _MAX_WINDOWS:
            break

    mean_scores = np.mean(np.stack(scores), axis=0)
    for idx in np.argsort(mean_scores)[::-1][:_TOP_CLASSES]:
        name = class_names[idx]
        if name in AUDIOSET_TO_TAXONOMY and mean_scores[idx] >= SCORE_THRESHOLD:
            return AUDIOSET_TO_TAXONOMY[name]
    return None


def top_classes(audio_16k, n=5):
    """
    Debug helper: the model's n best (class name, mean score) pairs.
    """
    model = _load()
    if not model or audio_16k is None or not len(audio_16k):
        return []
    import numpy as np

    interpreter, class_names = model
    input_index = interpreter.get_input_details()[0]['index']
    output_index = interpreter.get_output_details()[0]['index']
    audio = np.asarray(audio_16k, dtype=np.float32)
    peak = float(np.abs(audio).max())
    if peak > 1e-6:
        audio = audio * (0.95 / peak)
    if len(audio) < _WINDOW:
        audio = np.pad(audio, (0, _WINDOW - len(audio)))
    scores = []
    for start in range(0, len(audio) - _WINDOW + 1, _HOP):
        interpreter.set_tensor(input_index, audio[start:start + _WINDOW])
        interpreter.invoke()
        scores.append(interpreter.get_tensor(output_index).squeeze())
        if len(scores) >= _MAX_WINDOWS:
            break
    mean_scores = np.mean(np.stack(scores), axis=0)
    order = np.argsort(mean_scores)[::-1][:n]
    return [(class_names[i], float(mean_scores[i])) for i in order]
