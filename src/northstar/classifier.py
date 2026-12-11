"""
classifier.py

Filename- and signal-based classification of audio samples: which
instrument a sample is, and whether it is a loop or a one-shot.

Everything here is pure Python (no Essentia); the audio features it
needs (duration, BPM, onset count, tail energy) are computed by the
analysis worker and passed in.
"""

import re

# Below this length nothing is a usable loop; above LOOP_MIN_DURATION
# almost nothing is a one-shot (long pads/drones are caught by the
# name hint, which is checked first).
ONESHOT_MAX_DURATION = 1.0
LOOP_MIN_DURATION = 8.0

# Loops are cut to whole 4/4 bars; the tolerance absorbs sloppy trims
# and tempo-detection rounding.
_BAR_TARGETS = (1, 2, 4, 8, 16)
_BAR_TOLERANCE = 0.03

# Ordered by priority: the first group with a matching token wins, so
# the specific ("kick") beats the generic ("drum"), and "808 kick"
# counts as a kick rather than an 808 bass.
INSTRUMENT_KEYWORDS = [
    (frozenset({'kick', 'kicks', 'bd', 'bassdrum'}), ('Drums', 'Kick')),
    (frozenset({'snare', 'snares', 'sd', 'rim', 'rimshot'}), ('Drums', 'Snare')),
    (frozenset({'clap', 'claps'}), ('Drums', 'Clap')),
    (frozenset({'hihat', 'hihats', 'hat', 'hats', 'hh'}), ('Drums', 'Hi-Hat')),
    (frozenset({'crash', 'ride', 'cymbal', 'cymbals'}), ('Drums', 'Cymbal')),
    (frozenset({'tom', 'toms'}), ('Drums', 'Tom')),
    (frozenset({'perc', 'percs', 'percussion', 'shaker', 'shakers', 'tambourine',
                'tamb', 'conga', 'bongo', 'cowbell', 'clave', 'woodblock'}),
     ('Drums', 'Percussion')),
    (frozenset({'snap', 'snaps'}), ('Drums', 'Snap')),
    (frozenset({'vocal', 'vocals', 'vox', 'acapella', 'accapella', 'adlib',
                'adlibs', 'chant'}), ('Vocals', 'Vocal')),
    (frozenset({'808', '808s'}), ('Bass', '808')),
    (frozenset({'sub', 'subs', 'subbass'}), ('Bass', 'Sub Bass')),
    (frozenset({'bass', 'basses', 'bassline'}), ('Bass', 'Bass')),
    (frozenset({'pad', 'pads'}), ('Synth', 'Pad')),
    (frozenset({'lead', 'leads'}), ('Synth', 'Lead')),
    (frozenset({'pluck', 'plucks'}), ('Synth', 'Pluck')),
    (frozenset({'arp', 'arps', 'arpeggio'}), ('Synth', 'Arp')),
    (frozenset({'chord', 'chords', 'stab', 'stabs'}), ('Synth', 'Chords')),
    (frozenset({'synth', 'synths'}), ('Synth', 'Synth')),
    (frozenset({'piano', 'keys', 'rhodes', 'organ', 'keyboard'}), ('Keys', 'Keys')),
    (frozenset({'guitar', 'guitars', 'gtr', 'acoustic', 'strum'}), ('Guitar', 'Guitar')),
    (frozenset({'string', 'strings', 'violin', 'cello'}), ('Strings', 'Strings')),
    (frozenset({'brass', 'horn', 'horns', 'trumpet', 'sax', 'flute'}), ('Brass & Winds', 'Brass & Winds')),
    (frozenset({'riser', 'risers', 'uplifter', 'sweep', 'sweeps', 'downlifter',
                'whoosh'}), ('FX', 'Riser')),
    (frozenset({'impact', 'impacts', 'boom', 'braam'}), ('FX', 'Impact')),
    (frozenset({'fx', 'sfx', 'foley', 'noise', 'ambience', 'ambient', 'atmosphere',
                'atmos', 'drone', 'texture', 'textures'}), ('FX', 'FX')),
    (frozenset({'drum', 'drums', 'drumloop', 'break', 'breaks', 'breakbeat',
                'fill', 'fills', 'top', 'tops'}), ('Drums', 'Drums')),
    (frozenset({'melody', 'melodies', 'melodic', 'riff', 'riffs'}), ('Melodic', 'Melody')),
]


# What a producer searches by that is not an instrument: genre, character,
# and the gear or medium a sound came through. Packs label themselves this
# way ("Dusty Soul Chops/", "Dark Trap Melodies Vol 2/"), so the folder and
# file names are where these come from. Each entry is (tag, pattern); the
# pattern runs over the lowercased path with word edges on both sides, so
# "trap" never matches inside "strap".
DESCRIPTOR_TAGS = [
    # genre
    ('trap', r'trap'),
    ('drill', r'drill'),
    ('boom bap', r'boom[\s_-]*bap'),
    ('lo-fi', r'lo[\s_-]?fi'),
    ('r&b', r'r\s*&\s*b|rnb|r[\s_-]?n[\s_-]?b'),
    ('soul', r'soul|soulful'),
    ('jazz', r'jazz|jazzy'),
    ('funk', r'funk|funky'),
    ('g-funk', r'g[\s_-]?funk'),
    ('gospel', r'gospel'),
    ('afrobeats', r'afro|afrobeats?'),
    ('dancehall', r'dancehall'),
    ('reggaeton', r'reggaeton'),
    ('phonk', r'phonk'),
    ('plugg', r'plugg(?:nb)?'),
    ('rage', r'rage'),
    ('jersey club', r'jersey(?:[\s_-]*club)?'),
    ('detroit', r'detroit'),
    ('memphis', r'memphis'),
    ('west coast', r'west[\s_-]*coast'),
    ('house', r'house'),
    ('cinematic', r'cinematic|orchestral'),
    # character
    ('dark', r'dark'),
    ('chill', r'chill'),
    ('dusty', r'dusty'),
    ('sad', r'sad'),
    ('emotional', r'emotional|emo'),
    ('hard', r'hard'),
    ('aggressive', r'aggressive|aggro'),
    ('bouncy', r'bouncy|bounce'),
    ('gritty', r'gritty|grimy|grime'),
    ('dreamy', r'dreamy|dream'),
    ('eerie', r'eerie|creepy|spooky'),
    ('epic', r'epic'),
    ('smooth', r'smooth|mellow'),
    ('warm', r'warm'),
    ('punchy', r'punchy'),
    ('distorted', r'distorted|distortion|dist'),
    ('reversed', r'reversed?|rev'),
    ('chopped', r'chops?|chopped'),
    ('filtered', r'filtered'),
    ('pitched', r'pitched'),
    # source
    ('vinyl', r'vinyl|crackle'),
    ('tape', r'tape|cassette'),
    ('analog', r'analog(?:ue)?'),
    ('live', r'live'),
    ('sp-404', r'sp[\s_-]?404'),
    ('sp-1200', r'sp[\s_-]?1200'),
    ('mpc', r'mpc'),
]

_DESCRIPTOR_RES = [
    (tag, re.compile(rf'(?<![a-z])(?:{pattern})(?![a-z])'))
    for tag, pattern in DESCRIPTOR_TAGS
]


def _tokens(path):
    """
    Split a path into lowercase word/number tokens ("Kick808_03.wav"
    yields "kick", "808", "03", "wav").
    """
    return re.findall(r'[a-z]+|[0-9]+', path.lower())


def descriptor_tags(path):
    """
    The genre, character and source tags a path implies, in vocabulary
    order. Like classify_instrument, folder names count: a pack names its
    character once, on the folder, not on every file inside it.
    """
    text = path.lower()
    return [tag for tag, pattern in _DESCRIPTOR_RES if pattern.search(text)]


def classify_instrument(path):
    """
    Guess (family, instrument) from the tokens in a file's path.
    Folder names count too, since packs label by folder ("Kicks/01.wav").
    """
    tokens = set(_tokens(path))
    for keywords, result in INSTRUMENT_KEYWORDS:
        if tokens & keywords:
            return result
    return ('Unknown', 'Unknown')


def name_type_hint(path):
    """
    Return 'loop', 'oneshot', or None based on the file's path alone.
    """
    collapsed = re.sub(r'[^a-z0-9]', '', path.lower())
    if 'oneshot' in collapsed or '1shot' in collapsed:
        return 'oneshot'
    if {'loop', 'loops', 'loopable'} & set(_tokens(path)):
        return 'loop'
    return None


def fits_whole_bars(duration, bpm):
    """
    True when the file's length is a whole number of 4/4 bars at the
    given tempo -- the strongest sign that a sample is a loop.
    """
    if bpm <= 0 or duration <= 0:
        return False
    bars = duration * bpm / 60.0 / 4.0
    return any(abs(bars - target) / target <= _BAR_TOLERANCE
               for target in _BAR_TARGETS)


def classify_type(duration, bpm, onset_count, tail_ratio, name_hint=None):
    """
    Decide whether a sample is a "Loop" or a "One-Shot".

    Args:
        duration (float): Length in seconds.
        bpm (float): Detected tempo, 0 when unknown.
        onset_count (int): Number of detected note/hit onsets.
        tail_ratio (float): RMS of the last 20% of the file relative to
            the whole file -- near zero once a sound has decayed away,
            high when energy runs to the end (as in a seamless loop).
        name_hint (str): Optional 'loop'/'oneshot' from name_type_hint().
    """
    if duration < ONESHOT_MAX_DURATION:
        return 'One-Shot'
    if name_hint == 'oneshot':
        return 'One-Shot'
    if name_hint == 'loop':
        return 'Loop'
    if duration > LOOP_MIN_DURATION:
        return 'Loop'

    score = 0
    if fits_whole_bars(duration, bpm):
        score += 2
    if onset_count >= 4:
        score += 1
    elif onset_count <= 2:
        score -= 2
    if tail_ratio >= 0.1:
        score += 1
    elif tail_ratio < 0.02:
        score -= 1
    return 'Loop' if score > 0 else 'One-Shot'
