"""
main.py

This is the main entry point for Auxiox Northstar.
It opens the pywebview window that hosts the web-based GUI.

Run with `--selftest <folder>` to exercise the analysis engine headlessly
(no window) and print the results; this validates the packaged app's
worker processes without any clicking. It exits non-zero when a file fails
to analyze or nothing was found, so CI can use it as a smoke test.
"""

import multiprocessing
import sys

from northstar.web_gui import create_app


def _selftest(folder):
    import json
    from northstar.file_processor import FileProcessor
    processor = FileProcessor()
    processor.input_folder = folder
    files = processor.list_audio_files()
    rows, errors = [], []
    processor.analyze_files(files, lambda m: rows.append(str(m)), errors.append)
    print(json.dumps({'found': len(files), 'analyzed': rows, 'errors': errors},
                     indent=2))
    return 0 if files and not errors else 1


if __name__ == "__main__":
    # Analysis runs in spawned worker processes; in the frozen
    # (PyInstaller) app those workers re-run this executable, and
    # freeze_support() turns the re-runs into workers instead of
    # opening extra copies of the GUI. It must run before anything else
    # looks at sys.argv.
    multiprocessing.freeze_support()
    if len(sys.argv) >= 3 and sys.argv[1] == '--selftest':
        sys.exit(_selftest(sys.argv[2]))
    else:
        create_app()
