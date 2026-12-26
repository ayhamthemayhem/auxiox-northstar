# northstar.spec -- PyInstaller build for Auxiox Northstar.
#
#   pyinstaller northstar.spec --noconfirm
#
# Build the frontend first (npm run build --prefix frontend).

import re
import sys

# Essentia's macOS wheels for Python 3.13 and older link SDL through a
# Homebrew path, so the built app shows "Failed loading SDL2 library."
# on any Mac without Homebrew's sdl2. The 3.14 wheel doesn't use SDL.
if sys.platform == 'darwin' and sys.version_info < (3, 14):
    sys.exit('Build the macOS app with Python 3.14 or newer '
             '(older Essentia wheels make it fail on other Macs).')

# The version lives in one place, the package itself.
with open('src/northstar/__init__.py', encoding='utf-8') as handle:
    VERSION = re.search(r"__version__ = '([^']+)'", handle.read()).group(1)

a = Analysis(
    ['src/main.py'],
    pathex=['.'],  # Add project root path
    binaries=[],
    datas=[
        # YAMNet model + class map used for AI instrument detection
        ('src/northstar/models', 'northstar/models'),
        # Built web frontend (run `npm run build` in frontend/ first)
        ('src/northstar/ui', 'northstar/ui'),
    ],
    hiddenimports=[
        'northstar',        # Explicitly include local package
        'essentia',         # Include essentia if not auto-detected
        'ai_edge_litert',   # LiteRT runtime for the YAMNet model
        # Imported where they are used, so named here too: the CA bundle
        # for song lookups (the build machine's OpenSSL paths are not on
        # other Macs), and Foundation for moving copies to the Trash.
        'certifi',
        'Foundation',
    ],
    hookspath=['hooks'],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter'],  # GUI is pywebview now; keep Tcl/Tk out
    noarchive=False,
)

pyz = PYZ(a.pure)

# One-dir build: the executable ships next to its libraries instead of
# packing them inside itself. A one-file build must unpack the whole
# bundle (Essentia + NumPy, ~100 MB of native libraries) into a temp
# directory on every launch, which is what made startup take so long.
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='auxiox-northstar',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=True,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name='auxiox-northstar',
)

app = BUNDLE(
    coll,
    name='Auxiox Northstar.app',
    icon='icons/audio.icns',
    bundle_identifier='com.auxiox.northstar',
    version=VERSION,
    info_plist={
        'CFBundleDisplayName': 'Auxiox Northstar',
        'CFBundleShortVersionString': VERSION,
        'CFBundleVersion': VERSION,
        'NSHighResolutionCapable': True,
        # Essentia's macOS libraries are built for macOS 15; saying so
        # here gets older systems a clear message instead of a crash.
        'LSMinimumSystemVersion': '15.0',
    },
)
