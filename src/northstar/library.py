"""
library.py

The persistent sample library: everything analysis learned about each file,
plus what the producer added on top of it -- favorites, their own tags, and
the project and transport settings they left the app in.

Two JSON files live in the per-user app data folder:

    library.json  analysis results and the scanned folders. Large; rewritten
                  when a scan finishes.
    user.json     favorites, tags, song identifications, preferences.
                  Small; rewritten shortly after every change, so tagging a
                  sample never rewrites megabytes of analysis.

Both are written to a temporary file and renamed over the previous one, so
a crash mid-save leaves the last good version in place rather than half a
file. A file that cannot be parsed is set aside under a new name, never
overwritten: it may hold a producer's only copy of years of tagging.

Every method is safe to call from any thread -- the bridge, the scan thread
and the preview server all reach in here.
"""

import json
import os
import sys
import threading
import time

from northstar import dupes

SCHEMA = 1

# Bumped whenever analyze_audio_file starts producing something new. A
# sample analyzed by an older engine is re-analyzed on the next scan rather
# than shown with fields missing.
ANALYSIS_VERSION = 2

# A tag is a short label, not a note field.
MAX_TAG_LENGTH = 32


APP_FOLDER = 'Auxiox Northstar'

# The app was called Sample Organizer before 1.0. A library made under that
# name stays where it is and is used from there: besides favorites and tags
# it holds the synced renders, and DAW projects point at those files, so
# moving the folder would break them.
LEGACY_APP_FOLDERS = ('Sample Organizer',)


def data_dir():
    """
    Where the library lives: the platform's per-user application data folder.
    """
    if sys.platform == 'darwin':
        base = os.path.expanduser('~/Library/Application Support')
    elif os.name == 'nt':
        base = os.environ.get('APPDATA') or os.path.expanduser('~')
    else:
        base = os.environ.get('XDG_DATA_HOME') or os.path.expanduser('~/.local/share')
    return _library_folder(base)


def _library_folder(base):
    """
    The library folder under base: the app's own, unless only a library
    kept under an earlier name of the app exists, which is then used in place.
    """
    folder = os.path.join(base, APP_FOLDER)
    if not os.path.exists(folder):
        for name in LEGACY_APP_FOLDERS:
            legacy = os.path.join(base, name)
            if os.path.isdir(legacy):
                return legacy
    return folder


def normalize_tag(tag):
    """
    "  Boom   Bap " and "boom bap" are one tag. Returns "" for nothing usable.
    """
    if not isinstance(tag, str):
        return ''
    return ' '.join(tag.split()).lower()[:MAX_TAG_LENGTH]


def _inside(path, folder):
    folder = folder.rstrip('/\\')
    return path == folder or path.startswith(folder + os.sep)


class Library:
    """
    The library in memory, and its two files on disk.
    """

    def __init__(self, folder=None):
        self.folder = folder or data_dir()
        self.samples = {}      # full path -> row dict (see AudioMetaData.to_row)
        self.folders = []      # the roots the producer added, in order
        self.favorites = set()
        self.tags = {}         # full path -> [custom tag, ...]
        self.identified = {}   # full path -> the last song lookup (identify.py)
        self.prefs = {}
        self.problems = []     # messages for the log, collected while loading
        self._removed = None   # the last folder removed, for undo
        self._lock = threading.RLock()
        self._timer = None

    # --------------------------------------------------------------- disk
    def _path(self, name):
        return os.path.join(self.folder, name)

    def _read(self, name):
        path = self._path(name)
        if not os.path.exists(path):
            return {}
        try:
            with open(path, 'r', encoding='utf-8') as handle:
                data = json.load(handle)
            if not isinstance(data, dict):
                raise ValueError('not a JSON object')
            return data
        except (OSError, ValueError) as error:
            aside = f'{path}.unreadable-{int(time.time())}'
            try:
                os.replace(path, aside)
                self.problems.append(
                    f'{name} could not be read ({error}); it was kept as '
                    f'{os.path.basename(aside)} and a new one was started.')
            except OSError:
                self.problems.append(f'{name} could not be read ({error}).')
            return {}

    def _write(self, name, payload):
        os.makedirs(self.folder, exist_ok=True)
        path = self._path(name)
        temp = f'{path}.tmp'
        with open(temp, 'w', encoding='utf-8') as handle:
            json.dump(payload, handle, ensure_ascii=False, separators=(',', ':'))
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp, path)

    def load(self):
        library = self._read('library.json')
        user = self._read('user.json')
        with self._lock:
            self.samples = {}
            for row in library.get('samples', []):
                if isinstance(row, dict) and row.get('id'):
                    self.samples[row['id']] = row
            self.folders = [f for f in library.get('folders', []) if isinstance(f, str)]
            self.favorites = {p for p in user.get('favorites', []) if isinstance(p, str)}
            self.tags = {
                path: [normalize_tag(t) for t in tags if normalize_tag(t)]
                for path, tags in (user.get('tags') or {}).items()
                if isinstance(tags, list)
            }
            self.tags = {p: t for p, t in self.tags.items() if t}
            identified = user.get('identified')
            self.identified = {p: r for p, r in (identified or {}).items()
                               if isinstance(p, str) and isinstance(r, dict)}
            prefs = user.get('prefs')
            self.prefs = prefs if isinstance(prefs, dict) else {}

    def save_samples(self):
        with self._lock:
            payload = {
                'schema': SCHEMA,
                'folders': list(self.folders),
                'samples': list(self.samples.values()),
            }
        self._write('library.json', payload)

    @property
    def output_base(self):
        """Where Export copies to. A preference: it changes without a scan."""
        with self._lock:
            return self.prefs.get('output_base') or ''

    @output_base.setter
    def output_base(self, folder):
        self.set_prefs({'output_base': folder or ''})

    def _save_user_now(self):
        with self._lock:
            self._timer = None
            payload = {
                'schema': SCHEMA,
                'favorites': sorted(self.favorites),
                'tags': {p: t for p, t in self.tags.items() if t},
                'identified': dict(self.identified),
                'prefs': dict(self.prefs),
            }
        self._write('user.json', payload)

    def save_user(self, delay=0.5):
        """
        Write user.json shortly after the last change. Tagging ten samples
        in a row is one write, not ten.
        """
        with self._lock:
            if self._timer:
                self._timer.cancel()
            self._timer = threading.Timer(delay, self._save_user_now)
            self._timer.daemon = True
            self._timer.start()

    def flush(self):
        """Write anything still pending. Called when the window closes."""
        with self._lock:
            pending = self._timer is not None
            if self._timer:
                self._timer.cancel()
        if pending:
            self._save_user_now()

    # ------------------------------------------------------------ samples
    def snapshot(self):
        """Everything the frontend needs to draw the library, in one object."""
        with self._lock:
            return {
                'samples': list(self.samples.values()),
                'folders': list(self.folders),
                **self.user_layer(self.samples),
                'prefs': dict(self.prefs),
            }

    def user_layer(self, paths):
        """
        The favorites, tags and song lookups of the given samples. Those of
        files no longer in the library are kept on file but never sent: the
        frontend only ever hears about samples it can show.
        """
        with self._lock:
            return {
                'favorites': sorted(p for p in paths if p in self.favorites),
                'tags': {p: list(self.tags[p]) for p in paths if self.tags.get(p)},
                'identified': {p: self.identified[p] for p in paths if p in self.identified},
            }

    def put(self, row):
        with self._lock:
            self.samples[row['id']] = row

    def get(self, path):
        with self._lock:
            return self.samples.get(path)

    def under(self, folder):
        """Full paths of the samples that live inside a folder."""
        with self._lock:
            return [p for p in self.samples if _inside(p, folder)]

    def is_current(self, path, mtime, size):
        """
        True when a file was analyzed by this engine and has not changed
        since -- the check that lets a rescan skip it.
        """
        with self._lock:
            row = self.samples.get(path)
        return bool(row) and (row.get('v') == ANALYSIS_VERSION
                              and row.get('mtime') == mtime
                              and row.get('size') == size)

    def unfingerprinted(self, paths=None):
        """Samples, of `paths` or the whole library, without fingerprints."""
        with self._lock:
            rows = (self.samples.get(p) for p in paths) if paths is not None else self.samples.values()
            return [r['id'] for r in rows if r and not dupes.is_fingerprinted(r)]

    def set_fingerprints(self, path, fingerprints):
        """Store a sample's fingerprints; returns its row, or None if it is gone."""
        with self._lock:
            row = self.samples.get(path)
            if not row:
                return None
            row = {**row, **{k: fingerprints[k] for k in ('fh', 'ah', 'fv')}}
            self.samples[path] = row
            return row

    def remove(self, paths):
        """
        Forget samples' analysis. Their favorites and tags stay on file, keyed
        by path: they are the one thing a rescan cannot rebuild, and a folder
        removed by mistake, or a drive that was not plugged in, gets them back
        when its files return.
        """
        with self._lock:
            for path in paths:
                self.samples.pop(path, None)

    # ------------------------------------------------------------ folders
    def add_folder(self, folder):
        """
        Record a scanned root. A folder inside one already in the library is
        covered by it; a folder that contains existing roots replaces them.
        Returns the root the scan should be filed under.
        """
        folder = os.path.normpath(folder)
        with self._lock:
            for root in self.folders:
                if _inside(folder, root):
                    return root
            self.folders = [r for r in self.folders if not _inside(r, folder)]
            self.folders.append(folder)
            return folder

    def remove_folder(self, folder):
        folder = os.path.normpath(folder)
        with self._lock:
            removed = self.under(folder)
            # Kept until the next removal, so Undo puts the rows back as they
            # were instead of re-analyzing every file.
            self._removed = {
                'folder': folder,
                'position': self.folders.index(folder) if folder in self.folders else len(self.folders),
                'rows': [self.samples[p] for p in removed],
            }
            self.remove(removed)
            self.folders = [r for r in self.folders if r != folder]
        return removed

    def restore_folder(self):
        """
        Undo the last remove_folder. Returns what came back, or None when
        there is nothing to undo. Rows a rescan has since replaced win.
        """
        with self._lock:
            last, self._removed = self._removed, None
            if not last:
                return None
            for row in last['rows']:
                self.samples.setdefault(row['id'], row)
            if last['folder'] not in self.folders:
                self.folders.insert(min(last['position'], len(self.folders)), last['folder'])
            return last

    # -------------------------------------------------------- user layer
    def set_favorite(self, paths, on):
        with self._lock:
            for path in paths:
                if on:
                    self.favorites.add(path)
                else:
                    self.favorites.discard(path)
        self.save_user()

    def add_tag(self, paths, tag):
        tag = normalize_tag(tag)
        if not tag:
            return {}
        with self._lock:
            for path in paths:
                current = self.tags.setdefault(path, [])
                if tag not in current:
                    current.append(tag)
            changed = {p: list(self.tags[p]) for p in paths}
        self.save_user()
        return changed

    def remove_tag(self, paths, tag):
        tag = normalize_tag(tag)
        with self._lock:
            for path in paths:
                current = self.tags.get(path)
                if current and tag in current:
                    current.remove(tag)
                if path in self.tags and not self.tags[path]:
                    del self.tags[path]
            changed = {p: list(self.tags.get(p, [])) for p in paths}
        self.save_user()
        return changed

    def set_prefs(self, patch):
        if not isinstance(patch, dict):
            return
        with self._lock:
            self.prefs.update(patch)
        self.save_user()

    def set_identified(self, path, result):
        with self._lock:
            self.identified[path] = result
        self.save_user()

    def absorb(self, keeper, copies):
        """
        Give the copy being kept what the producer put on the copies about to
        go: a favorite, their tags, a song lookup. Returns what changed, so
        unabsorb can take it back on Undo.
        """
        with self._lock:
            change = {'favorite': False, 'tags': [], 'identified': False}
            if keeper not in self.favorites and any(c in self.favorites for c in copies):
                self.favorites.add(keeper)
                change['favorite'] = True
            own = self.tags.setdefault(keeper, [])
            for copy in copies:
                for tag in self.tags.get(copy, []):
                    if tag not in own:
                        own.append(tag)
                        change['tags'].append(tag)
            if not own:
                del self.tags[keeper]
            found = [self.identified[c] for c in copies if c in self.identified]
            if keeper not in self.identified and found:
                self.identified[keeper] = max(found, key=lambda r: (bool(r.get('match')), r.get('at') or 0))
                change['identified'] = True
        self.save_user()
        return change

    def unabsorb(self, keeper, change):
        with self._lock:
            if change.get('favorite'):
                self.favorites.discard(keeper)
            if change.get('tags') and keeper in self.tags:
                self.tags[keeper] = [t for t in self.tags[keeper] if t not in change['tags']]
                if not self.tags[keeper]:
                    del self.tags[keeper]
            if change.get('identified'):
                self.identified.pop(keeper, None)
        self.save_user()
