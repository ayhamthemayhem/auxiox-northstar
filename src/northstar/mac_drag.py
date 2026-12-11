"""
mac_drag.py

Dragging a real file out of the window and into a DAW.

The obvious approach -- an HTML5 `dragstart` that puts the file on the
DataTransfer -- does not work here. WKWebView (what pywebview uses on macOS)
has no support for handing a file promise to an external drop target, so the
drag either never leaves the window or arrives in Ableton as a plain string.
The gesture would look implemented and do nothing.

So the drag is done natively instead. A transparent NSView is parked on top
of the webview, exactly over the row's drag grip, and re-parked whenever the
pointer enters a different row. Because it sits above the web content it
receives the mouse-down itself, and can open a real NSDraggingSession
carrying file URLs -- the same pasteboard contents Finder would put there.
Every DAW that accepts a Finder drag accepts this one.

The overlay covers only the grip (a couple dozen pixels), so it never eats a
click meant for the row, and a press that never turns into a drag is handed
back to the page as an ordinary row selection.

macOS only. On other platforms nothing here is imported and the frontend
falls back to an HTML5 drag.
"""

import os

import AppKit
import Foundation
import objc

# The pointer has to travel this far with the button down before we call it a
# drag. Below it, the gesture is a click and the row just gets selected --
# without a threshold, a twitchy mouse turns every click into a dropped file.
DRAG_THRESHOLD = 3.0

# Icon size for the drag image, matching what Finder uses for a file drag.
ICON = 48.0


class DragOverlay(AppKit.NSView):
    """
    The transparent drag source that shadows the hovered row's grip.
    """

    def initWithFrame_(self, frame):
        self = objc.super(DragOverlay, self).initWithFrame_(frame)
        if self is None:
            return None
        self.paths = []
        self.on_click = None
        self.origin = None
        return self

    # A drag source has to declare what it permits, or the drop target
    # refuses it. Copy: the sample is never moved out of the user's library.
    def draggingSession_sourceOperationMaskForDraggingContext_(self, session, context):
        return AppKit.NSDragOperationCopy

    def resetCursorRects(self):
        cursor = AppKit.NSCursor.openHandCursor()
        self.addCursorRect_cursor_(self.bounds(), cursor)

    def mouseDown_(self, event):
        self.origin = event.locationInWindow()

    def mouseDragged_(self, event):
        if self.origin is None or not self.paths:
            return
        here = event.locationInWindow()
        if (abs(here.x - self.origin.x) < DRAG_THRESHOLD
                and abs(here.y - self.origin.y) < DRAG_THRESHOLD):
            return
        self.origin = None
        self._begin_drag(event)

    def mouseUp_(self, event):
        # Pressed and released without travelling: treat it as a click on the
        # row, so the grip is not a dead zone.
        was_press = self.origin is not None
        self.origin = None
        if was_press and self.on_click:
            self.on_click()

    def _begin_drag(self, event):
        workspace = AppKit.NSWorkspace.sharedWorkspace()
        items = []
        for index, path in enumerate(self.paths):
            if not os.path.exists(path):
                continue
            url = Foundation.NSURL.fileURLWithPath_(path)
            item = AppKit.NSDraggingItem.alloc().initWithPasteboardWriter_(url)
            icon = workspace.iconForFile_(path)
            # Fan the icons out a few points each so a multi-file drag reads
            # as a stack rather than one file.
            offset = min(index, 3) * 4.0
            frame = AppKit.NSMakeRect(offset, -offset, ICON, ICON)
            item.setDraggingFrame_contents_(frame, icon)
            items.append(item)

        if items:
            self.beginDraggingSessionWithItems_event_source_(items, event, self)


class DragBridge:
    """
    Positions the overlay from coordinates the frontend reports, and holds the
    file paths the next drag should carry.
    """

    def __init__(self):
        self._overlay = None
        self._webview = None
        self._host = None
        self._select = None

    def attach(self, native_window, on_row_click):
        """
        Hang the overlay over the webview, and report whether it worked.

        Idempotent, and safe to call late: pywebview does not install the web
        view as the window's content until some way into startup, so the first
        attempt (at window-shown) can legitimately find nothing. Callers retry
        on the way into a drag, by which point the view certainly exists.
        """
        if self._overlay is not None:
            return True
        if native_window is None:
            return False

        self._select = on_row_click
        host = native_window.contentView()
        webkit = _find_webview(host)
        if webkit is None:
            return False

        overlay = DragOverlay.alloc().initWithFrame_(
            AppKit.NSMakeRect(-1000, -1000, 0, 0))
        overlay.on_click = self._clicked
        host.addSubview_positioned_relativeTo_(overlay, AppKit.NSWindowAbove, None)

        self._overlay = overlay
        self._webview = webkit
        self._host = host
        return True

    @property
    def attached(self):
        return self._overlay is not None

    def _clicked(self):
        if self._select and self._overlay is not None:
            self._select(list(self._overlay.paths))

    def arm(self, paths, x, y, width, height):
        """
        Move the overlay over a grip at (x, y, width, height) -- CSS pixels,
        measured from the top-left of the web viewport -- and load it with the
        files that grip should drag.
        """
        if self._overlay is None:
            return
        paths = [p for p in paths if p]
        if not paths:
            self.disarm()
            return

        def place():
            self._overlay.paths = paths
            bounds = self._webview.bounds()
            # CSS y runs downward from the top of the viewport; an unflipped
            # NSView's y runs upward from the bottom.
            top = y if self._webview.isFlipped() else (
                bounds.size.height - y - height)
            rect = AppKit.NSMakeRect(bounds.origin.x + x,
                                     bounds.origin.y + top, width, height)
            # convertRect:fromView: absorbs whatever nesting and inset the
            # window's content hierarchy happens to have.
            self._overlay.setFrame_(
                self._host.convertRect_fromView_(rect, self._webview))
            self._overlay.window().invalidateCursorRectsForView_(self._overlay)

        _on_main_thread(place)

    def disarm(self):
        """
        Park the overlay off-screen. Called when the pointer leaves the table
        or the rows move under it (a scroll invalidates the armed rectangle).
        """
        if self._overlay is None:
            return

        def clear():
            self._overlay.paths = []
            self._overlay.setFrame_(AppKit.NSMakeRect(-1000, -1000, 0, 0))

        _on_main_thread(clear)


def _find_webview(view):
    """
    Depth-first search for the WKWebView. pywebview has moved it around
    between releases, so locate it by class instead of by attribute.
    """
    if view is None:
        return None
    if view.isKindOfClass_(AppKit.NSClassFromString('WKWebView')):
        return view
    for child in view.subviews():
        found = _find_webview(child)
        if found is not None:
            return found
    return None


def _on_main_thread(fn):
    """
    AppKit is main-thread-only, and pywebview dispatches js_api calls off it.
    """
    if Foundation.NSThread.isMainThread():
        fn()
    else:
        Foundation.NSOperationQueue.mainQueue().addOperationWithBlock_(fn)
