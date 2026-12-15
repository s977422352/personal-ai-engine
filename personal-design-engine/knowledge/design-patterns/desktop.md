# Desktop Application UI Patterns (Native / Webview Shells)

## When to use
Electron, Tauri, PyWebView, WebView2, PyQt/PySide, SwiftUI/AppKit, WPF/WinUI, Avalonia, JavaFX, GTK.

## Direction
- **Desktop-native feel**: compact control heights (28–34px), OS-appropriate font stack, native menus/shortcuts, resizable panes, persistent window state, respect system theme & accent where sensible.
- **Layout**: toolbar/ribbon or menu bar + sidebar + main workspace + optional inspector; status bar for background tasks; keyboard-first shortcuts; multi-panel split with drag handles.
- **Information density**: higher than web marketing; comparable to dashboard but with native conventions (denser toolbars, context menus).

## Platform nuance
- **macOS**: traffic-light spacing in custom titlebars, ⌘ shortcuts, SF font fallback, vibrancy only where appropriate.
- **Windows**: Segoe UI Variable, WinUI/Fluent patterns, Alt mnemonics, DPI scaling.
- **Linux**: system theme/font variability; test common GTK/Qt font setups.
- **Webview shells (PyWebView/WebView2/Tauri/Electron)**: CSS pixels ≠ device pixels; test at 100%, 125%, 150% DPI; window min sizes; native scrollbars; text selection behavior; file drop; system dark mode changes.

## Verification (required beyond browser tests)
- Run the real desktop app; capture screenshots at normal + min window size and different DPI/zoom.
- Verify system font rendering, scroll behaviour, window controls/titlebar overlap, and native menu availability.
- A browser-only pass is **never** sufficient for desktop shell UI.

## Anti-patterns
- Using web-style 48px padding and giant mobile controls in a desktop tool.
- Custom titlebar overlapping native window controls or breaking drag regions.
- Ignoring DPI → blurry or clipped UI.
- Hover-only actions without keyboard/menu equivalents.
- Electron app that looks like a landing page rather than a tool.
