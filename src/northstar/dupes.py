"""
dupes.py

What makes two samples the same sample, and putting the extra copies in the
Trash.

Two fingerprints are kept per sample:

    fh  the file's bytes. Equal means an identical file: a copy, or the same
        file under another name.
    ah  the decoded audio, as the analysis reads it. Equal means the same
        sound in a different wrapper: WAV and AIFF of one recording, a FLAC
        of it, or a file a DAW re-saved with its own metadata.

Both are exact. Two takes of a kick, or one sample at two sample rates, are
different files here on purpose: only exact matches are offered for clean-up,
because a clean-up that guesses is one that deletes a producer's sample.
"""

import hashlib
import os
import sys

# Bumped when the fingerprints change, so old ones are recomputed rather
# than compared with new ones.
FINGERPRINT_VERSION = 1

_CHUNK = 1 << 20


def file_hash(path):
    digest = hashlib.blake2b(digest_size=16)
    with open(path, 'rb') as handle:
        for block in iter(lambda: handle.read(_CHUNK), b''):
            digest.update(block)
    return digest.hexdigest()


def audio_hash(audio):
    """
    The decoded samples, as MonoLoader returns them (mono float32 at 44.1
    kHz). Lossless formats of one recording decode to identical samples.
    """
    import numpy as np
    data = np.ascontiguousarray(audio, dtype=np.float32)
    return hashlib.blake2b(data.tobytes(), digest_size=16).hexdigest()


def fingerprint_file(file_path):
    """
    Both fingerprints of one file, for a sample analyzed before the app kept
    them. Runs in a worker process, like analysis.
    """
    import essentia.standard as es
    audio = es.MonoLoader(filename=file_path)()
    return {'path': file_path, 'fh': file_hash(file_path), 'ah': audio_hash(audio),
            'fv': FINGERPRINT_VERSION}


def is_fingerprinted(row):
    return bool(row) and row.get('fv') == FINGERPRINT_VERSION and bool(row.get('fh'))


def same_sample(a, b):
    """'file', 'audio', or None: how two library rows are the same sample."""
    if not (is_fingerprinted(a) and is_fingerprinted(b)):
        return None
    if a['fh'] == b['fh']:
        return 'file'
    if a.get('ah') and a['ah'] == b.get('ah'):
        return 'audio'
    return None


# ------------------------------------------------------------------ trash

class TrashError(Exception):
    pass


def move_to_trash(path):
    """
    Move a file to the Trash and return where it went, so it can be put
    back. macOS only for now, like the app.
    """
    if sys.platform != 'darwin':
        raise TrashError('Moving files to the Trash is only available on macOS for now.')
    from Foundation import NSFileManager, NSURL
    ok, landed, error = NSFileManager.defaultManager().trashItemAtURL_resultingItemURL_error_(
        NSURL.fileURLWithPath_(path), None, None)
    if not ok:
        raise TrashError(str(error.localizedDescription()) if error else 'the Trash refused it')
    return landed.path() if landed else None


def put_back(trashed, original):
    """
    Return a trashed file to where it was. Refuses rather than overwrite a
    file that has since taken its place.
    """
    if not trashed or not os.path.exists(trashed):
        raise TrashError('it is no longer in the Trash')
    if os.path.exists(original):
        raise TrashError('another file now has its name')
    os.makedirs(os.path.dirname(original), exist_ok=True)
    os.replace(trashed, original)
