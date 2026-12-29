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
   computer's default browser. It prints available local-network addresses;
   the app displays the selected address at the bottom of the page. Keep the terminal or command
   window open while using the app. Press Ctrl+C there to stop the server.

Browsers restrict JavaScript modules and WebAssembly assets opened directly
from file:// URLs. The launchers therefore serve site/index.html through a
temporary http://127.0.0.1 address before opening it. To use a tablet, connect
it to the same trusted Wi-Fi network as the computer and enter the Local network
address shown at the bottom of Fieldnote in its browser. If prompted, allow the
server on private networks only. Do not expose it to public networks or configure
router port forwarding.

The offline app includes an optional shared ABC library. Fieldnote stores its
files in the library folder beside the site folder. Manage .abc files directly
in that folder with the host computer's file manager. Fieldnote cannot add or
remove library files; any device on the same private network can browse and
download them without pairing. The server exposes only app files and regular
.abc files inside this dedicated library folder, not other files on the
computer. Stop the launcher to stop sharing.

After adding or removing .abc files directly in the library folder, choose
Refresh in Fieldnote to update the displayed list. On a tablet or another
computer, open the Fieldnote local-network address and choose Library to browse,
open, or download those scores.

Conversion runs in each browser. Only ABC files intentionally placed in the
shared library are stored on the host and made readable over the local network.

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
