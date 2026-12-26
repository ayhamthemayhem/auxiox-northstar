"""
identify.py

Looking up which song a sample came from, for clearing it: the one feature
that talks to the internet, and only when the producer asks for one sample.

A mono clip of the sample (its first 20 seconds, leading silence trimmed)
goes to AudD's recognition API with the producer's own token. Nothing else
leaves the machine. The answer is boiled down to what a clearance request
needs: the recording (title, artist, label, ISRC, release), the song's
writers, and where in it the sampled part plays.

Producers pitch what they sample, and a pitched clip rarely matches the
record it came from. On request the lookup is retried with the clip moved
back by up to four semitones each way, speed and pitch together, the way a
sampler pitches -- one lookup per step, stopping at the first match.
"""

import io
import json
import os
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import wave

ENDPOINT = 'https://api.audd.io/'
TOKEN_URL = 'https://dashboard.audd.io/'
SAMPLE_RATE = 44100
MAX_SECONDS = 20
SILENCE = 10 ** (-50 / 20)  # -50 dBFS
# The order pitched lookups go in: the original first, then outward.
PITCH_STEPS = (0, -1, 1, -2, 2, -3, 3, -4, 4)
TIMEOUT = 30
CREDENTIALS = 'credentials.json'


class IdentifyError(Exception):
    pass


# ------------------------------------------------------------ credentials

def _credentials_path(folder):
    return os.path.join(folder, CREDENTIALS)


def load_token(folder):
    try:
        with open(_credentials_path(folder), encoding='utf-8') as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        return ''
    token = data.get('audd_token') if isinstance(data, dict) else ''
    return token if isinstance(token, str) else ''


def save_token(folder, token):
    """
    Kept beside the library, readable by this user alone, and never sent
    to the interface: it only learns whether a token is set.
    """
    os.makedirs(folder, exist_ok=True)
    path = _credentials_path(folder)
    if not token:
        try:
            os.remove(path)
        except FileNotFoundError:
            pass
        return
    temp = f'{path}.tmp'
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as handle:
        json.dump({'audd_token': token}, handle)
    os.replace(temp, path)


# ------------------------------------------------------------------- clip

def prepare_clip(path, semitones=0):
    """
    The clip as WAV bytes: mono, 16-bit, 44.1 kHz, leading silence trimmed,
    at most MAX_SECONDS of the sample, moved by `semitones` (speed and pitch
    together, as a sampler does).
    """
    import essentia.standard as es
    import numpy as np

    audio = es.MonoLoader(filename=path)()
    loud = np.flatnonzero(np.abs(audio) > SILENCE)
    if not len(loud):
        raise IdentifyError('This sample is silent, so there is nothing to look up.')
    audio = audio[loud[0]:loud[0] + MAX_SECONDS * SAMPLE_RATE]
    if semitones:
        # More samples at the same rate play slower and lower.
        factor = 2 ** (-semitones / 12)
        audio = es.Resample(inputSampleRate=SAMPLE_RATE,
                            outputSampleRate=round(SAMPLE_RATE * factor))(audio)
    pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype('<i2')
    out = io.BytesIO()
    with wave.open(out, 'wb') as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(SAMPLE_RATE)
        writer.writeframes(pcm.tobytes())
    return out.getvalue()


# ---------------------------------------------------------------- request

def _ssl_context():
    # The packaged app has no system Python whose certificates it could
    # borrow, so it carries its own.
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def _post(token, clip):
    boundary = uuid.uuid4().hex
    fields = (('api_token', token), ('return', 'apple_music,spotify'))
    body = b''.join(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
        for name, value in fields)
    body += (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="clip.wav"\r\n'
             'Content-Type: audio/wav\r\n\r\n').encode() + clip + f'\r\n--{boundary}--\r\n'.encode()
    request = urllib.request.Request(ENDPOINT, data=body, headers={
        'Content-Type': f'multipart/form-data; boundary={boundary}',
        'User-Agent': 'Auxiox-Northstar',
    })
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT, context=_ssl_context()) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as error:
        raise IdentifyError(f'AudD answered with an error ({error.code}). Try again in a moment.')
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        reason = getattr(error, 'reason', error)
        raise IdentifyError(f'Could not reach AudD ({reason}). Check your internet connection.')
    except ValueError:
        raise IdentifyError('AudD sent an answer this app could not read.')


_ERRORS = {
    900: 'AudD did not accept your token. Check it, or your plan, at dashboard.audd.io.',
    901: 'AudD needs a token for this. Add yours in Identify.',
    902: 'Your AudD lookups have run out for now. Check your plan at dashboard.audd.io.',
    300: 'This sample is too short to identify: a lookup needs a few seconds of audio.',
    400: 'The clip was too large for AudD.',
    500: 'AudD could not read the clip.',
}


def _check(reply):
    if not isinstance(reply, dict):
        raise IdentifyError('AudD sent an answer this app could not read.')
    if reply.get('status') == 'success':
        return reply.get('result') or None
    error = reply.get('error') or {}
    code = error.get('error_code', reply.get('error_code'))
    message = error.get('error_message', reply.get('error_message')) or 'unknown error'
    raise IdentifyError(_ERRORS.get(code, f'AudD could not identify it: {message}'))


# ----------------------------------------------------------------- answer

def _clean_link(url):
    """A store link without the referral parameters it came with."""
    if not url:
        return None
    parts = urllib.parse.urlsplit(url)
    keep = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query) if k == 'i']
    return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(keep)))


def _year(*dates):
    years = [int(d[:4]) for d in dates if isinstance(d, str) and d[:4].isdigit()]
    return min(years) if years else None


def describe(result):
    """
    What a clearance request needs, from AudD's answer. Store blocks fill
    in what the main answer leaves out: the writers, the ISRC, and the
    original release year where the main answer dates a reissue.
    """
    apple = result.get('apple_music') or {}
    spotify = result.get('spotify') or {}
    album = spotify.get('album') or {}
    return {
        'title': result.get('title') or apple.get('name') or spotify.get('name') or '',
        'artist': result.get('artist') or apple.get('artistName') or '',
        'album': result.get('album') or apple.get('albumName') or '',
        'label': result.get('label') or album.get('label') or '',
        'year': _year(result.get('release_date'), apple.get('releaseDate'), album.get('release_date')),
        'writers': apple.get('composerName') or '',
        'isrc': apple.get('isrc') or (spotify.get('external_ids') or {}).get('isrc') or '',
        'timecode': result.get('timecode') or '',
        'links': {
            'song': result.get('song_link') or None,
            'apple_music': _clean_link(apple.get('url')),
            'spotify': (spotify.get('external_urls') or {}).get('spotify') or None,
        },
    }


def identify(path, token, steps=(0,), on_attempt=None):
    """
    Look a sample up, trying each pitch step in turn until one matches.

    Returns {'match': description or None, 'shift': the step that matched,
    'tried': the steps tried, 'at': when}. Raises IdentifyError when a
    lookup fails outright; a lookup that finds nothing is not a failure.
    """
    if not token:
        raise IdentifyError('Add your AudD token first.')
    tried = []
    for step in steps:
        if on_attempt:
            on_attempt(step)
        reply = _check(_post(token, prepare_clip(path, step)))
        tried.append(step)
        if reply:
            return {'match': describe(reply), 'shift': step, 'tried': tried, 'at': time.time()}
    return {'match': None, 'shift': None, 'tried': tried, 'at': time.time()}
