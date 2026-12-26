"""
audio_metadata.py

This module defines the AudioMetaData class that holds
the metadata for an audio file, such as BPM, key, original path,
and file name. It also includes a method to save the metadata to a file.
"""

import os


class AudioMetaData:
    """
    Stores metadata for an audio file.

    Attributes:
        filename (str): Name of the audio file.
        bpm (int): Beats per minute; 0 when not applicable (one-shots).
        key (str): Musical key; "" when not applicable (drums).
        original_path (str): The directory where the file was originally found.
        sample_type (str): "Loop" or "One-Shot".
        family (str): Broad instrument family (Drums, Bass, Synth, ...).
        instrument (str): Specific instrument (Kick, Snare, Pad, ...).
        classified_by (str): How the instrument was identified --
            'name' (path keywords), 'ai' (audio model), or "" (unknown).
        duration (float): Length in seconds.
        peaks (str): The waveform overview, base64 of one byte per column.
        tags (list): Genre/character/source tags implied by the path.
        fingerprints (dict): 'fh', 'ah' and 'fv', how duplicates are
            recognized (see dupes.py); empty for a sample analyzed before
            the app kept them.
    """

    def __init__(self, filename: str, bpm: int, key: str, original_path: str,
                 sample_type: str = "", family: str = "Unknown",
                 instrument: str = "Unknown", classified_by: str = "",
                 duration: float = 0.0, peaks: str = "", tags=None,
                 fingerprints=None):
        self.filename = filename
        self.bpm = bpm
        self.key = key
        self.original_path = original_path
        self.sample_type = sample_type
        self.family = family
        self.instrument = instrument
        self.classified_by = classified_by
        self.duration = duration
        self.peaks = peaks
        self.tags = list(tags or [])
        self.fingerprints = dict(fingerprints or {})

    @property
    def full_path(self):
        return os.path.join(self.original_path, self.filename)

    def to_row(self):
        """
        The sample as the library stores it and the frontend shows it.
        """
        return {
            'id': self.full_path,
            'file': self.filename,
            'path': self.original_path,
            'type': self.sample_type,
            'instrument': self.instrument,
            'family': self.family,
            'ai': self.classified_by == 'ai',
            'bpm': self.bpm or None,
            'key': self.key or None,
            'duration': round(self.duration, 3),
            'peaks': self.peaks,
            'auto_tags': self.tags,
            **self.fingerprints,
        }

    @classmethod
    def from_row(cls, row):
        return cls(
            filename=row['file'],
            bpm=row.get('bpm') or 0,
            key=row.get('key') or '',
            original_path=row['path'],
            sample_type=row.get('type') or '',
            family=row.get('family') or 'Unknown',
            instrument=row.get('instrument') or 'Unknown',
            classified_by='ai' if row.get('ai') else '',
            duration=row.get('duration') or 0.0,
            peaks=row.get('peaks') or '',
            tags=row.get('auto_tags') or [],
            fingerprints={k: row[k] for k in ('fh', 'ah', 'fv') if row.get(k)},
        )

    def __str__(self):
        return (f"{self.filename}: {self.sample_type or 'Unknown type'}, "
                f"{self.instrument}, {self.bpm} BPM, Key: {self.key}, "
                f"Path: {self.original_path}")

    def save_to_file(self, filepath: str):
        """
        Save metadata to a text file.

        Args:
            filepath (str): The file path where metadata will be saved.
        """
        with open(filepath, 'w') as f:
            f.write(f"Filename: {self.filename}\n")
            f.write(f"Type: {self.sample_type}\n")
            f.write(f"Family: {self.family}\n")
            f.write(f"Instrument: {self.instrument}\n")
            f.write(f"BPM: {self.bpm}\n")
            f.write(f"Key: {self.key}\n")
            f.write(f"Original Path: {self.original_path}\n")
