Fieldnote — offline edition

This bundle contains the complete app, Pyodide runtime, converter sources,
fonts, and local server binaries for Windows and macOS. End users do not need
Node.js, Python, Go, or an internet connection.

See LICENSE.md for Fieldnote's license scope and the third-party attribution
and license inventory.

Supported systems: Windows x64, macOS Intel, and macOS Apple Silicon. A modern
browser is required.

Run the generated bundle
------------------------

1. Extract the complete fieldnote-offline.zip archive.
2. On Windows, double-click launch-windows.bat.
3. On macOS, double-click launch-macos.command.
4. The launcher starts a server bound only to this computer and opens the app
   in the default browser. The terminal or command window must stay open while
   using the app. Press Ctrl+C there to stop the server.

Browsers restrict JavaScript modules and WebAssembly assets opened directly
from file:// URLs. The launchers therefore serve site/index.html through a
temporary http://127.0.0.1 address before opening it. No score data is sent to
the server or to the network; conversion runs in the browser.

On macOS, Gatekeeper may ask you to confirm the unsigned local server the first
time you launch it. If blocked, control-click launch-macos.command in Finder,
choose Open, and confirm the prompt.

Build a fresh bundle from the source workspace
----------------------------------------

Run:
  pnpm --filter @workspace/bagpipe-abc-converter run package:offline

For maintainers: the build machine needs pnpm, Go, zip, and the project
dependencies. The downloaded bundle itself has no Node.js, Python, or Go
runtime requirement.
