"""
main.py

This is the main entry point for Auxiox Northstar.
It opens the pywebview window that hosts the web-based GUI.

Run with `--selftest <folder>` to exercise the analysis engine headlessly
(no window) and print the results; this validates the packaged app's
worker processes without any clicking. It also checks, offline, what the
duplicate clean-up and song lookups need from the bundle. It exits non-zero
when a file fails to analyze, a check fails or nothing was found, so CI can
use it as a smoke test.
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
    rows, errors, prints = [], [], []

    def on_result(metadata):
        rows.append(str(metadata))
        prints.append(bool((metadata.fingerprints or {}).get('ah')))

    processor.analyze_files(files, on_result, errors.append)
    checks = _selftest_features(files[0]) if files else {}
    checks['fingerprinted'] = sum(prints)
    print(json.dumps({'found': len(files), 'analyzed': rows, 'errors': errors,
                      'checks': checks}, indent=2))
    ok = (files and not errors and all(prints)
          and all(v for k, v in checks.items() if k != 'fingerprinted'))
    return 0 if ok else 1


def _selftest_features(path):
    """
    What the duplicate clean-up and song lookups need from the packaged app,
    checked without going online or touching the Trash: a CA bundle for
    HTTPS, Foundation for the Trash, and a lookup clip built from a sample.
    """
    from northstar import identify
    checks = {}
    try:
        checks['https'] = bool(identify._ssl_context().cert_store_stats().get('x509_ca'))
    except Exception:
        checks['https'] = False
    try:
        from Foundation import NSFileManager
        checks['trash'] = NSFileManager.defaultManager() is not None
    except Exception:
        checks['trash'] = sys.platform != 'darwin'
    try:
        checks['clip'] = len(identify.prepare_clip(path, -2)) > 44
    except Exception:
        checks['clip'] = False
    return checks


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
