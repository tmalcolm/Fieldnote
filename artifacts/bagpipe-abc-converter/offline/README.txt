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
4. The launcher starts the embedded web server and opens the app in the
   computer's default browser. It prints the local-network addresses and the
   app displays them at the bottom of the page. Keep the terminal or command
   window open while using the app. Press Ctrl+C there to stop the server.

Browsers restrict JavaScript modules and WebAssembly assets opened directly
from file:// URLs. The launchers therefore serve site/index.html through a
temporary http://127.0.0.1 address before opening it. To use a tablet, connect
it to the same trusted Wi-Fi network as the computer and enter one of the
displayed Local network addresses in its browser. If prompted, allow the server
on private networks only. Do not expose it to public networks or configure
router port forwarding. The server only serves app files; score data stays in
each browser and conversion runs on that device.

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
