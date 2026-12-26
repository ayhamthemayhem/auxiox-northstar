"""
file_processor.py

This module defines the FileProcessor class which is responsible
for listing, analyzing, and copying audio files. It leverages Essentia
for audio analysis and uses AudioMetaData to store metadata for each file.

Analysis runs in a pool of worker processes so it can use every CPU core
without blocking the GUI, and Essentia is imported lazily inside the
workers so launching the app stays fast.
"""

import base64
import os
import shutil
import threading
from concurrent.futures import ProcessPoolExecutor, as_completed

from northstar import ai_classifier, classifier, dupes
from northstar.audio_metadata import AudioMetaData

AUDIO_EXTENSIONS = ('.wav', '.flac', '.mp3', '.aiff', '.aif')

# Columns in a row's waveform overview. Enough for the shape of a loop to
# read at the width the list draws it, small enough that a library of ten
# thousand samples keeps its overviews in a couple of megabytes.
PEAK_COLUMNS = 128


def _clean_key(key):
    """
    Make a key string safe to use in folder and file names.
    """
    return key.replace(' ', '_').replace('#', 'sharp')


def waveform_peaks(audio, columns=PEAK_COLUMNS):
    """
    One peak per column, scaled so the loudest column is 255, packed as
    base64 bytes. Peak rather than RMS, for the same reason the transport
    draws peaks: an averaged one-shot looks like a flat line, and the
    transient is what a producer scans a list for.
    """
    import numpy as np

    count = len(audio)
    if not count:
        return ''
    magnitude = np.abs(audio)
    if count < columns:
        magnitude = np.pad(magnitude, (0, columns - count))
        count = columns
    usable = count - count % columns
    peaks = magnitude[:usable].reshape(columns, -1).max(axis=1)
    top = float(peaks.max())
    if top <= 1e-9:
        return base64.b64encode(bytes(columns)).decode('ascii')
    scaled = np.clip(np.round(peaks / top * 255), 0, 255).astype(np.uint8)
    return base64.b64encode(scaled.tobytes()).decode('ascii')


def analyze_audio_file(file_path, input_root=""):
    """
    Analyze a single audio file. Runs in a worker process.

    Args:
        file_path (str): Full path of the audio file.
        input_root (str): The selected input folder; only the path below
            it is used for name-based classification, so unrelated
            parent folder names ("~/Music/Loops") can't mislabel files.

    Returns:
        AudioMetaData: The extracted metadata.
    """
    # Imported here, not at module top: the GUI process never pays
    # Essentia's import cost, only the analysis workers do (once each).
    import essentia.standard as es
    import numpy as np

    audio = es.MonoLoader(filename=file_path)()
    duration = len(audio) / 44100.0  # MonoLoader resamples to 44.1 kHz
    # Read here, while the file is at hand: how duplicates are recognized.
    fingerprints = {'fh': dupes.file_hash(file_path), 'ah': dupes.audio_hash(audio),
                    'fv': dupes.FINGERPRINT_VERSION}

    try:
        class_path = os.path.relpath(file_path, input_root) if input_root else file_path
    except ValueError:
        class_path = file_path
    family, instrument = classifier.classify_instrument(class_path)
    name_hint = classifier.name_type_hint(class_path)
    classified_by = 'name' if family != 'Unknown' else ''

    # Names told us nothing -- listen to the audio instead (local
    # YAMNet model; returns None when it is not confident).
    if family == 'Unknown':
        try:
            audio_16k = es.Resample(
                inputSampleRate=44100,
                outputSampleRate=ai_classifier.SAMPLE_RATE)(audio)
            ai_result = ai_classifier.classify(audio_16k)
            if ai_result:
                family, instrument = ai_result
                classified_by = 'ai'
        except Exception:
            pass

    try:
        onset_times, _ = es.OnsetRate()(audio)
        onset_count = len(onset_times)
    except Exception:
        onset_count = 1

    tail = audio[int(len(audio) * 0.8):]
    overall_rms = float(np.sqrt(np.mean(np.square(audio)))) if len(audio) else 0.0
    tail_rms = float(np.sqrt(np.mean(np.square(tail)))) if len(tail) else 0.0
    tail_ratio = tail_rms / overall_rms if overall_rms > 1e-9 else 0.0

    # Tempo is meaningless for a one-shot, so skip the extractor when the
    # sample is clearly one (big speedup on packs full of short hits).
    bpm = 0.0
    surely_oneshot = (name_hint == 'oneshot'
                      or (duration < classifier.ONESHOT_MAX_DURATION and name_hint != 'loop'))
    if not surely_oneshot:
        try:
            # "degara" is several times faster than the default
            # "multifeature" method, which mainly exists to compute a
            # confidence value this app never uses.
            bpm, _, _, _, _ = es.RhythmExtractor2013(method="degara")(audio)
        except Exception:
            bpm = 0.0

    sample_type = classifier.classify_type(
        duration, bpm, onset_count, tail_ratio, name_hint)
    if sample_type == 'One-Shot':
        bpm = 0.0

    # A musical key for drums is noise, not information.
    key_str = ""
    if family != 'Drums':
        try:
            key, scale, _ = es.KeyExtractor()(audio)
            key_str = f"{key} {scale.capitalize()}" if key and scale else ""
        except Exception:
            key_str = ""

    return AudioMetaData(
        filename=os.path.basename(file_path),
        bpm=round(bpm),
        key=key_str,
        original_path=os.path.dirname(file_path),
        sample_type=sample_type,
        family=family,
        instrument=instrument,
        classified_by=classified_by,
        duration=duration,
        peaks=waveform_peaks(audio),
        # The scanned folder's own name joins the tag text even though the
        # instrument classifier never sees it: a pack names its character
        # once, on the top folder ("Dusty Soul Chops"), which is exactly
        # the folder a producer picks.
        tags=classifier.descriptor_tags(
            os.path.join(os.path.basename(os.path.normpath(input_root)), class_path)
            if input_root else class_path),
        fingerprints=fingerprints,
    )


class FileProcessor:
    """
    Handles audio file processing and file management.
    """

    def __init__(self):
        self.input_folder = ""
        self.output_base = ""
        self.analysis_data = []
        self.cancel_event = threading.Event()

    def list_audio_files(self, folder=None):
        """
        Collect all audio files in a folder (the input folder by default)
        in a single walk.

        Returns:
            list: Full paths of the audio files found.
        """
        found = []
        for root, _, files in os.walk(folder or self.input_folder):
            for file in files:
                if file.lower().endswith(AUDIO_EXTENSIONS):
                    found.append(os.path.join(root, file))
        return found

    def cancel(self):
        """
        Ask a running analysis to stop; files already being processed
        finish, everything still queued is dropped.
        """
        self.cancel_event.set()

    def analyze_files(self, files, table_callback, log_callback, input_root=None):
        """
        Analyze audio files in parallel and store metadata.

        Args:
            files (list): Full paths of the audio files to analyze.
            table_callback (callable): Receives the AudioMetaData of
                each successfully analyzed file.
            log_callback (callable): Receives an error string for each
                file that failed.
            input_root (str): The folder the files were found in; names
                below it are what classification reads. Defaults to the
                input folder.
        """
        self.analysis_data = []
        self.cancel_event.clear()
        root = input_root or self.input_folder

        # Leave one core for the GUI and the rest of the system.
        max_workers = max(1, (os.cpu_count() or 2) - 1)

        with ProcessPoolExecutor(max_workers=max_workers) as executor:
            futures = {
                executor.submit(analyze_audio_file, file_path, root): file_path
                for file_path in files
            }
            for future in as_completed(futures):
                if self.cancel_event.is_set():
                    for pending in futures:
                        pending.cancel()
                    break
                file_path = futures[future]
                try:
                    metadata = future.result()
                except Exception as e:
                    log_callback(f"Analysis error {os.path.basename(file_path)}: {str(e)}")
                    continue

                self.analysis_data.append(metadata)
                table_callback(metadata)

    def fingerprint_files(self, files, result_callback, log_callback):
        """
        Fingerprint samples analyzed before the app kept fingerprints,
        without analyzing them again: a read and a decode per file, no
        tempo or key work.

        Args:
            files (list): Full paths.
            result_callback (callable): Receives {'path', 'fh', 'ah', 'fv'}.
            log_callback (callable): Receives an error string per failure.
        """
        self.cancel_event.clear()
        max_workers = max(1, (os.cpu_count() or 2) - 1)
        with ProcessPoolExecutor(max_workers=max_workers) as executor:
            futures = {executor.submit(dupes.fingerprint_file, path): path for path in files}
            for future in as_completed(futures):
                if self.cancel_event.is_set():
                    for pending in futures:
                        pending.cancel()
                    break
                path = futures[future]
                try:
                    result = future.result()
                except Exception as e:
                    log_callback(f"Could not check {os.path.basename(path)} for duplicates: {e}")
                    continue
                result_callback(result)

    def _output_dir_for(self, metadata):
        """
        Build the destination folder for a sample:
        Loops/{family}/{bpm}bpm/{key} or One Shots/{family}/{instrument}.
        Segments whose value is unknown are simply omitted.
        """
        parts = [self.output_base]
        if metadata.sample_type == "Loop":
            parts.append("Loops")
            parts.append(metadata.family)
            if metadata.bpm:
                parts.append(f"{metadata.bpm}bpm")
            if metadata.key:
                parts.append(_clean_key(metadata.key))
        else:
            parts.append("One Shots")
            parts.append(metadata.family)
            if metadata.instrument not in ("Unknown", metadata.family):
                parts.append(metadata.instrument)
        return os.path.join(*parts)

    def _new_filename(self, metadata):
        """
        Append the useful metadata (tempo, key) to the copied file's name.
        """
        stem, ext = os.path.splitext(metadata.filename)
        if metadata.bpm:
            stem += f"_{metadata.bpm}bpm"
        if metadata.key:
            stem += f"_{_clean_key(metadata.key)}"
        return stem + ext

    @staticmethod
    def _unique_path(output_dir, filename):
        """
        Never overwrite: different source folders often contain files
        with the same name, and they land in one bucket here.
        """
        stem, ext = os.path.splitext(filename)
        candidate = os.path.join(output_dir, filename)
        counter = 1
        while os.path.exists(candidate):
            candidate = os.path.join(output_dir, f"{stem}_{counter}{ext}")
            counter += 1
        return candidate

    def copy_files(self, log_callback, progress_callback=None, items=None):
        """
        Copy files to a new folder structure based on their metadata.

        Args:
            log_callback (callable): Function to update the log.
            progress_callback (callable): Called as (done, total) after
                each file, successful or not.
            items (list): The AudioMetaData to copy; the last analysis
                run's results when omitted.

        Returns:
            dict: {'copied', 'failed', 'total', 'cancelled'} counts so the
            caller can report an honest outcome instead of assuming success.
        """
        self.cancel_event.clear()
        items = self.analysis_data if items is None else items
        total = len(items)
        copied = failed = done = 0
        cancelled = False
        for metadata in items:
            if self.cancel_event.is_set():
                cancelled = True
                break
            try:
                output_dir = self._output_dir_for(metadata)
                os.makedirs(output_dir, exist_ok=True)

                original_file = os.path.join(
                    metadata.original_path, metadata.filename)
                output_path = self._unique_path(
                    output_dir, self._new_filename(metadata))

                shutil.copy2(original_file, output_path)
                copied += 1
                log_callback(f"Copied: {metadata.filename} -> {output_path}")
            except Exception as e:
                failed += 1
                log_callback(f"Copy error {metadata.filename}: {str(e)}")
            done += 1
            if progress_callback:
                progress_callback(done, total)
        return {'copied': copied, 'failed': failed, 'total': total,
                'cancelled': cancelled}
