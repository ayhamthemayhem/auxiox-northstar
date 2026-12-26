"""
web_gui.py

Web-based GUI for Auxiox Northstar: a pywebview window renders
the Vue frontend from northstar/ui and talks to Python through
the Api bridge below.

JS -> Python: window.pywebview.api.<method>() calls (adding and rescanning
library folders, favorites and tags, export, previewing and dragging).
Python -> JS: the frontend polls poll_events() a few times per second and
applies the returned events. Analysis callbacks only append to the event
queue, so no cross-thread UI calls exist anywhere.

Auditioning a sample does not go through this bridge: preview_server.py
streams the bytes over localhost instead, because the bridge is a poor
place to move a megabyte of audio. Dragging a sample into a DAW does not
go through the web layer at all -- see mac_drag.py.
"""

import base64
import os
import re
import subprocess
import sys
import threading
import time
from collections import deque

import webview
from webview.dom import DOMEventHandler

from northstar import dupes, identify
from northstar.audio_metadata import AudioMetaData
from northstar.file_processor import FileProcessor
from northstar.library import ANALYSIS_VERSION, Library
from northstar.preview_server import PreviewServer

if sys.platform == 'darwin':
    from northstar import mac_drag
else:
    mac_drag = None

# pywebview 5 exposes FOLDER_DIALOG; newer versions use the FileDialog enum
_FOLDER_DIALOG = getattr(webview, 'FOLDER_DIALOG', None)
if _FOLDER_DIALOG is None:
    _FOLDER_DIALOG = webview.FileDialog.FOLDER


def _inside(path, folder):
    path = os.path.realpath(path)
    folder = os.path.realpath(folder)
    return path == folder or path.startswith(folder + os.sep)


def dropped_folder(event):
    """
    The first folder in a pywebview drop event, or None. pywebview resolves
    each dropped item's real path; the page itself only ever sees a name.
    """
    files = ((event or {}).get('dataTransfer') or {}).get('files') or []
    for item in files:
        path = (item or {}).get('pywebviewFullPath')
        if path and os.path.isdir(path):
            return os.path.normpath(path)
    return None


class Api:
    """
    The object exposed to JavaScript as window.pywebview.api.
    """

    def __init__(self):
        self.processor = FileProcessor()
        self.window = None  # attached by create_app() after window creation
        self._events = deque()
        self._lock = threading.Lock()
        self._busy = False
        self.library = Library()
        self.library.load()
        self.preview = PreviewServer()
        self.preview.library_provider = self.library.snapshot
        # Everything already in the library must be previewable from the
        # first frame, before any folder is picked in this session.
        for folder in self.library.folders:
            self.preview.allow(folder)
        for message in self.library.problems:
            self._emit('log', message=message)
        self.drag = mac_drag.DragBridge() if mac_drag else None
        self._drag_warned = False
        self._drop_ready = False
        self._cleaned = None       # the last duplicate clean-up, for Undo
        self._identifying = set()  # samples with a song lookup under way

    # ------------------------------------------------------------- events
    def _emit(self, event_type, **data):
        data['type'] = event_type
        with self._lock:
            self._events.append(data)

    def poll_events(self):
        """
        Drain queued events; the frontend calls this a few times a second.
        """
        out = []
        with self._lock:
            while self._events and len(out) < 1000:
                out.append(self._events.popleft())
        return out

    def get_state(self):
        return {
            'busy': self._busy,
            # Where the frontend fetches audio and the saved library from,
            # and whether the drag grip is a real OS drag or the HTML5
            # fallback.
            'audio_base': self.preview.base_url,
            'audio_token': self.preview.token,
            'library_url': self.preview.library_url,
            'native_drag': self.drag is not None,
            'identify': self.identify_status(),
        }

    # ------------------------------------------------------------ folders
    def add_folder(self):
        """
        Pick a folder of samples and scan it into the library.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        chosen = self.window.create_file_dialog(_FOLDER_DIALOG)
        if not chosen:
            return {'ok': False, 'cancelled': True}
        return self._add(os.path.normpath(chosen[0]))

    def _add(self, folder):
        """A folder picked in the dialog or dropped on the window."""
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        if self.library.output_base and _inside(folder, self.library.output_base):
            return {'ok': False, 'error': (
                'That folder is inside your export folder. Add the original '
                'samples instead, so copies are not listed twice.')}
        self.library.add_folder(folder)
        return self._start_scan(folder)

    def _on_drop(self, event):
        """
        A drop on the window. The frontend did not ask for this one, so the
        outcome reaches it as an event instead of a return value.
        """
        folder = dropped_folder(event)
        if folder is None:
            if not ((event or {}).get('dataTransfer') or {}).get('files'):
                return  # a sample's own grip dropped back on the window
            self._emit('added', ok=False, error=(
                'Drop a folder of samples. Single files are not added on '
                'their own: the library is built from folders.'))
            return
        self._emit('added', **self._add(folder))

    def rescan_folder(self, folder):
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        if not folder or not os.path.isdir(folder):
            return {'ok': False, 'error': f'{folder} is no longer available.'}
        return self._start_scan(os.path.normpath(folder))

    def remove_folder(self, folder):
        """
        Take a folder out of the library. Nothing on disk is touched.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        removed = self.library.remove_folder(folder)
        self.library.save_samples()
        return {'ok': True, 'removed': removed, 'folders': list(self.library.folders)}

    def undo_remove_folder(self):
        """
        Put back the folder removed last, rows, favorites and tags as they
        were, without re-analyzing anything.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        restored = self.library.restore_folder()
        if restored is None:
            return {'ok': False, 'error': 'There is no removed folder to put back.'}
        self.library.save_samples()
        paths = [row['id'] for row in restored['rows']]
        return {'ok': True, 'folders': list(self.library.folders),
                'samples': restored['rows'], **self.library.user_layer(paths)}

    def _start_scan(self, folder):
        self._busy = True
        threading.Thread(target=self._run_scan, args=(folder,), daemon=True).start()
        # The folder list can change shape on an add (a parent folder
        # absorbs the roots inside it), so the caller gets it whole.
        return {'ok': True, 'folder': folder, 'folders': list(self.library.folders)}

    def select_output_folder(self):
        chosen = self.window.create_file_dialog(_FOLDER_DIALOG)
        if chosen:
            self.library.output_base = os.path.normpath(chosen[0])
        return self.library.output_base or None

    # --------------------------------------------------------- user layer
    def set_favorite(self, paths, on):
        self.library.set_favorite(list(paths or []), bool(on))
        return True

    def add_tag(self, paths, tag):
        return self.library.add_tag(list(paths or []), tag)

    def remove_tag(self, paths, tag):
        return self.library.remove_tag(list(paths or []), tag)

    def set_prefs(self, patch):
        self.library.set_prefs(patch)
        return True

    # ------------------------------------------------------------ previewing
    def reveal_file(self, path):
        """
        Show a sample where it actually lives -- the escape hatch when the
        user wants the file itself, not a preview of it.
        """
        if not path or not os.path.isfile(path):
            return False
        if sys.platform == 'darwin':
            subprocess.Popen(['open', '-R', path])
        elif os.name == 'nt':
            subprocess.Popen(['explorer', '/select,', os.path.normpath(path)])
        else:
            subprocess.Popen(['xdg-open', os.path.dirname(path)])
        return True

    def write_render(self, name, data):
        """
        Save a tempo- and key-matched render the frontend made, so it can be
        dragged into a DAW like any other file. Renders are kept, not
        cleaned up: a DAW project that used one points at this file.
        """
        folder = os.path.join(self.library.folder, 'Synced Renders')
        os.makedirs(folder, exist_ok=True)
        stem = re.sub(r'[^\w\-. ()#&,]+', '_', os.path.splitext(name or '')[0]).strip(' ._')
        path = os.path.join(folder, (stem or 'render')[:150] + '.wav')
        with open(path, 'wb') as handle:
            handle.write(base64.b64decode(data))
        return path

    # ---------------------------------------------------------------- drag
    def _attach_drag(self):
        """
        Put the drag overlay in place, retrying until the native view exists.
        Returns False once it is clear this window will never have one, which
        is the frontend's cue to fall back to an HTML5 drag.
        """
        if not self.drag or not self.window:
            return False
        if self.drag.attach(self.window.native, self._grip_clicked):
            return True
        if not self._drag_warned:
            self._drag_warned = True
            self._emit('log', message=(
                'Native drag is unavailable in this window — dragging a '
                'sample may not reach your DAW. Use Reveal to drag it from '
                'Finder instead.'))
        return False

    def arm_drag(self, paths, x, y, width, height):
        """
        Called as the pointer enters a row: park the native drag overlay over
        that row's grip, loaded with the files it should carry.
        """
        if not self._attach_drag():
            return False
        self.drag.arm(paths, x, y, width, height)
        return True

    def disarm_drag(self):
        if self.drag and self.drag.attached:
            self.drag.disarm()
        return True

    def _grip_clicked(self, paths):
        """
        A press on the grip that never became a drag. The overlay swallowed
        the click, so hand it back to the row it belongs to.
        """
        if not paths or not self.window:
            return
        path = paths[0].replace('\\', '\\\\').replace("'", "\\'")
        self.window.evaluate_js(
            f"window.__selectSamplePath && window.__selectSamplePath('{path}')")

    # ----------------------------------------------------------- scanning
    def _run_scan(self, folder):
        name = os.path.basename(folder.rstrip('/\\')) or folder
        try:
            self._emit('status', state='listing', folder=name)
            # Everything about to land in the list must be previewable.
            self.preview.allow(folder)
            files = self.processor.list_audio_files(folder)

            # Files that left the folder since the last scan leave the
            # library. Their favorites and tags stay on file and come back
            # with them if they return.
            on_disk = set(files)
            gone = [p for p in self.library.under(folder) if p not in on_disk]
            if gone:
                self.library.remove(gone)
                self._emit('removed', paths=gone)

            # Unchanged files analyzed by this engine are skipped, so a
            # rescan of a big library costs seconds, not the whole run.
            stats, todo = {}, []
            for path in files:
                try:
                    info = os.stat(path)
                except OSError:
                    continue
                stats[path] = (info.st_mtime, info.st_size)
                if not self.library.is_current(path, info.st_mtime, info.st_size):
                    todo.append(path)
            reused = len(files) - len(todo)

            if not files:
                self._emit('log', message=f'No audio files found in {folder}.')
            self._emit('start', total=len(todo), folder=name, reused=reused)

            progress = {'done': 0}
            errors = {'count': 0}
            now = time.time()

            def on_result(metadata):
                progress['done'] += 1
                row = metadata.to_row()
                mtime, size = stats.get(row['id'], (None, None))
                previous = self.library.get(row['id']) or {}
                row.update(v=ANALYSIS_VERSION, mtime=mtime, size=size,
                           added=previous.get('added') or now)
                self.library.put(row)
                # A file coming back (a folder re-added, a drive plugged in
                # again) brings the favorite and tags it had.
                user = {k: v for k, v in self.library.user_layer([row['id']]).items() if v}
                self._emit('row', done=progress['done'], row=row, **user)

            def on_error(message):
                progress['done'] += 1
                errors['count'] += 1
                self._emit('log', message=message)
                self._emit('progress', done=progress['done'])

            if todo:
                self.processor.analyze_files(todo, on_result, on_error, input_root=folder)
            # Samples analyzed before the app kept fingerprints get them now,
            # while the folder is being read anyway.
            checked = 0
            if not self.processor.cancel_event.is_set():
                checked = self._fingerprint(self.library.unfingerprinted(files), name)
            self.library.save_samples()
            self._emit('summary', op='analyze', folder=name,
                       done=progress['done'], total=len(todo), found=len(files),
                       reused=reused, removed=len(gone), errors=errors['count'],
                       checked=checked, cancelled=self.processor.cancel_event.is_set())
        except Exception as e:
            self._emit('log', message=f'Scanning {name} failed: {e}')
            try:
                self.library.save_samples()
            except OSError as save_error:
                self._emit('log', message=f'Saving the library failed: {save_error}')
        finally:
            self._busy = False
            self._emit('status', state='idle')

    def cancel_analysis(self):
        # Sets the shared cancel event, so it stops a copy run too.
        self.processor.cancel()
        return True

    def open_output_folder(self):
        path = self.library.output_base
        if not path or not os.path.isdir(path):
            return False
        if sys.platform == 'darwin':
            subprocess.Popen(['open', path])
        elif os.name == 'nt':
            os.startfile(path)
        else:
            subprocess.Popen(['xdg-open', path])
        return True

    # --------------------------------------------------------------- copy
    def start_copy(self, paths=None):
        """
        Copy samples into the organized folder tree. `paths` limits the run
        to what the producer filtered or selected; omitted, it is the whole
        library.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        output = self.library.output_base
        if not output:
            return {'ok': False, 'error': 'Choose an export folder first.'}
        if any(_inside(output, root) for root in self.library.folders):
            return {'ok': False, 'error': (
                'The export folder is inside a library folder, so the copies '
                'would be scanned back in. Choose a folder outside it.')}
        rows = ([self.library.get(p) for p in paths] if paths
                else self.library.snapshot()['samples'])
        items = [AudioMetaData.from_row(r) for r in rows if r]
        if not items:
            return {'ok': False, 'error': 'Nothing to copy.'}
        self._busy = True
        threading.Thread(target=self._run_copy, args=(items,), daemon=True).start()
        return {'ok': True, 'total': len(items)}

    def _run_copy(self, items):
        try:
            self.processor.output_base = self.library.output_base
            self._emit('start', total=len(items))
            self._emit('status', state='copying')
            result = self.processor.copy_files(
                lambda message: self._emit('log', message=message),
                lambda done, total: self._emit('progress', done=done),
                items=items)
            self._emit('summary', op='copy',
                       copied=result['copied'], failed=result['failed'],
                       total=result['total'], cancelled=result['cancelled'],
                       output=self.processor.output_base)
            self._emit('log', message=(
                f"Copy run: {result['copied']} copied, "
                f"{result['failed']} failed, "
                f"{result['total']} total"
                f"{' (cancelled)' if result['cancelled'] else ''}."))
        except Exception as e:
            self._emit('log', message=f'Copying failed: {e}')
        finally:
            self._busy = False
            self._emit('status', state='idle')

    # --------------------------------------------------------- duplicates
    def _fingerprint(self, paths, name):
        """
        Fingerprint `paths` (see dupes.py), reporting progress as its own
        phase. Returns how many were fingerprinted.
        """
        if not paths:
            return 0
        self._emit('status', state='checking', folder=name)
        self._emit('start', total=len(paths))
        progress = {'done': 0, 'ok': 0}

        def on_result(result):
            progress['done'] += 1
            row = self.library.set_fingerprints(result['path'], result)
            if row:
                progress['ok'] += 1
                self._emit('fingerprinted', done=progress['done'], row=row)
            else:
                self._emit('progress', done=progress['done'])

        def on_error(message):
            progress['done'] += 1
            self._emit('log', message=message)
            self._emit('progress', done=progress['done'])

        self.processor.fingerprint_files(paths, on_result, on_error)
        return progress['ok']

    def check_duplicates(self):
        """
        Fingerprint every sample in the library that has no fingerprints
        yet: those analyzed before the app looked for duplicates.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        paths = [p for p in self.library.unfingerprinted() if os.path.isfile(p)]
        if not paths:
            return {'ok': True, 'total': 0}
        self._busy = True
        threading.Thread(target=self._run_check, args=(paths,), daemon=True).start()
        return {'ok': True, 'total': len(paths)}

    def _run_check(self, paths):
        try:
            checked = self._fingerprint(paths, 'your library')
            self.library.save_samples()
            self._emit('summary', op='check', checked=checked, total=len(paths),
                       errors=len(paths) - checked,
                       cancelled=self.processor.cancel_event.is_set())
        except Exception as e:
            self._emit('log', message=f'Checking for duplicates failed: {e}')
        finally:
            self._busy = False
            self._emit('status', state='idle')

    def _unchanged(self, row):
        """The file is still the one its fingerprints were taken from."""
        try:
            info = os.stat(row['id'])
        except OSError:
            return False
        return info.st_size == row.get('size') and info.st_mtime == row.get('mtime')

    def clean_duplicates(self, plan):
        """
        Move extra copies to the Trash. `plan` is [{'keep': path, 'remove':
        [paths]}]; every copy is checked here again, whatever the interface
        thought: it must be the same sample as the one kept, unchanged since
        it was fingerprinted, and the kept file must still be there.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        plan = [item for item in plan or [] if isinstance(item, dict)]
        # A file kept anywhere in the plan is never removed anywhere in it,
        # and no file is removed twice.
        kept = {item.get('keep') for item in plan}
        seen = set()
        groups, skipped = [], 0
        for item in plan:
            keeper = self.library.get(item.get('keep'))
            if not keeper or not self._unchanged(keeper):
                skipped += len(item.get('remove') or [])
                continue
            copies = []
            for path in item.get('remove') or []:
                row = self.library.get(path)
                if (row and path not in kept and path not in seen
                        and dupes.same_sample(keeper, row) and self._unchanged(row)):
                    copies.append(row)
                    seen.add(path)
                else:
                    skipped += 1
            if copies:
                groups.append((keeper['id'], copies))
        total = sum(len(c) for _, c in groups)
        if not total:
            return {'ok': False, 'error': (
                'Nothing was moved: those copies changed or went missing since '
                'they were checked. Rescan the folder and try again.')}
        self._busy = True
        threading.Thread(target=self._run_clean, args=(groups, total, skipped), daemon=True).start()
        return {'ok': True, 'total': total, 'skipped': skipped}

    def _run_clean(self, groups, total, skipped):
        moved, failed, done = [], 0, 0
        changes = []
        try:
            self._emit('status', state='cleaning')
            self._emit('start', total=total)
            for keeper, copies in groups:
                gone = []
                for row in copies:
                    try:
                        trashed = dupes.move_to_trash(row['id'])
                        moved.append({'path': row['id'], 'trashed': trashed, 'row': row, 'keep': keeper})
                        gone.append(row['id'])
                    except (dupes.TrashError, OSError) as error:
                        failed += 1
                        self._emit('log', message=f"Could not move {row['file']} to the Trash: {error}")
                    done += 1
                    self._emit('progress', done=done)
                if gone:
                    changes.append((keeper, self.library.absorb(keeper, gone)))
            removed = [m['path'] for m in moved]
            self.library.remove(removed)
            self.library.save_samples()
            self._cleaned = {'moved': moved, 'changes': changes} if moved else None
            if removed:
                self._emit('removed', paths=removed)
            keepers = [k for k, _ in changes]
            self._emit('summary', op='clean', moved=len(moved), failed=failed,
                       skipped=skipped, total=total, **self.library.user_layer(keepers))
            for m in moved:
                self._emit('log', message=f"Moved to the Trash: {m['path']} (kept {m['keep']})")
        except Exception as e:
            self._emit('log', message=f'Cleaning up duplicates failed: {e}')
        finally:
            self._busy = False
            self._emit('status', state='idle')

    def undo_clean(self):
        """
        Put the copies the last clean-up moved back where they were, and take
        back what the kept copies were given.
        """
        if self._busy:
            return {'ok': False, 'error': 'Already working — wait for the current scan or copy.'}
        last, self._cleaned = self._cleaned, None
        if not last:
            return {'ok': False, 'error': 'There is no clean-up to undo.'}
        restored, failed = [], {}
        for m in last['moved']:
            try:
                dupes.put_back(m['trashed'], m['path'])
                self.library.put(m['row'])
                restored.append(m['row'])
            except (dupes.TrashError, OSError) as error:
                failed[m['keep']] = True
                self._emit('log', message=f"Could not put back {m['path']}: {error}")
        # A kept copy gives back what it was given only once all its copies
        # are back: otherwise their favorites and tags would have nowhere to
        # be seen.
        keepers = []
        for keeper, change in last['changes']:
            if not failed.get(keeper):
                self.library.unabsorb(keeper, change)
            keepers.append(keeper)
        self.library.save_samples()
        paths = [r['id'] for r in restored] + keepers
        return {'ok': True, 'samples': restored, 'failed': len(last['moved']) - len(restored),
                **self.library.user_layer(paths), 'keepers': keepers}

    # ----------------------------------------------------------- identify
    def identify_status(self):
        return {'configured': bool(identify.load_token(self.library.folder)),
                'token_url': identify.TOKEN_URL}

    def set_identify_token(self, token):
        token = (token or '').strip()
        identify.save_token(self.library.folder, token)
        return self.identify_status()

    def identify_sample(self, path, pitched=False):
        """
        Look a sample up with AudD. Runs in the background; the outcome
        arrives as 'identify' events.
        """
        row = self.library.get(path)
        if not row or not os.path.isfile(path):
            return {'ok': False, 'error': 'That sample is no longer on disk.'}
        token = identify.load_token(self.library.folder)
        if not token:
            return {'ok': False, 'error': 'Add your AudD token first.', 'needs_token': True}
        if path in self._identifying:
            return {'ok': False, 'error': 'Already looking this sample up.'}
        previous = self.library.identified.get(path) or {}
        tried_before = [] if previous.get('match') else (previous.get('tried') or [])
        steps = [s for s in (identify.PITCH_STEPS if pitched else (0,)) if s not in tried_before]
        if not steps:
            steps = list(identify.PITCH_STEPS if pitched else (0,))
            tried_before = []
        self._identifying.add(path)
        threading.Thread(target=self._run_identify, args=(path, token, steps, tried_before),
                         daemon=True).start()
        return {'ok': True, 'lookups': len(steps)}

    def _run_identify(self, path, token, steps, tried_before):
        try:
            result = identify.identify(
                path, token, steps,
                on_attempt=lambda step: self._emit('identify', path=path, state='working',
                                                   step=step, of=len(steps)))
            if not result['match']:
                result['tried'] = sorted(set(tried_before) | set(result['tried']), key=abs)
                # Looking again and finding nothing does not erase an earlier
                # match: the record did not stop existing.
                earlier = self.library.identified.get(path) or {}
                if earlier.get('match'):
                    result = {**earlier, 'checked_again': result['at']}
            self.library.set_identified(path, result)
            self._emit('identify', path=path, state='done', result=result)
        except identify.IdentifyError as error:
            self._emit('identify', path=path, state='error', error=str(error))
        except Exception as error:
            self._emit('identify', path=path, state='error', error=f'The lookup failed: {error}')
            self._emit('log', message=f'Identifying {os.path.basename(path)} failed: {error}')
        finally:
            self._identifying.discard(path)

    # ---------------------------------------------------------- lifecycle
    def _on_loaded(self):
        # Best-effort: the web view is normally in place by now, so the
        # overlay is ready before the first hover rather than during it.
        # arm_drag retries if it isn't.
        if self.drag:
            self.drag.attach(self.window.native, self._grip_clicked)
        # A folder dropped on the window from Finder or Explorer is added like
        # one picked in the dialog. Registered once: a reload fires this again.
        if not self._drop_ready:
            try:
                self.window.dom.document.events.drop += DOMEventHandler(
                    self._on_drop, prevent_default=True)
                self._drop_ready = True
            except Exception as error:
                self._emit('log', message=f'Dropping folders on the window is unavailable: {error}')

    def _on_closed(self, *args):
        # Closing the window mid-run should stop the worker pool too, and
        # a tag added a moment ago must not die in the save timer.
        self.processor.cancel()
        self.library.flush()
        self.preview.stop()


def create_app():
    """
    Create the window and run the UI event loop (blocks until closed).
    """
    api = Api()
    api.preview.start()
    ui_path = os.path.join(os.path.dirname(__file__), 'ui', 'index.html')
    window = webview.create_window(
        'Auxiox Northstar', ui_path, js_api=api,
        width=1280, height=860, min_size=(960, 640))
    api.window = window
    window.events.closed += api._on_closed
    window.events.loaded += api._on_loaded
    # http_server: serve the ui/ folder over localhost so the built
    # frontend's module scripts and relative assets load correctly.
    webview.start(http_server=True)
