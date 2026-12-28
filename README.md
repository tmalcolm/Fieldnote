# Fieldnote

Fieldnote converts Bagpipe Music Writer `.bmw` and `.bww` scores to ABC
notation. The offline edition processes scores in your browser and does not
upload them.

## Download the offline app

The [Fieldnote offline packaging workflow](https://github.com/tmalcolm/Fieldnote/actions/workflows/package-offline-converter.yaml)
creates separate Windows and macOS ZIP artifacts. Open its latest successful
run and download the matching artifact:

- [Windows x64 ZIP](https://github.com/tmalcolm/Fieldnote/actions/workflows/package-offline-converter.yaml) — artifact name: `fieldnote-windows`
- [macOS ZIP](https://github.com/tmalcolm/Fieldnote/actions/workflows/package-offline-converter.yaml) — artifact name: `fieldnote-macos`

GitHub attaches these ZIPs to individual workflow runs, so the links open the
workflow page rather than pointing to a permanent, run-specific file URL. The
workflow runs after relevant pushes or can be started manually from GitHub's
Actions tab.

## Run the downloaded app

1. Download the Windows or macOS artifact and extract it.
2. On Windows, double-click `launch-windows.bat`.
3. On macOS, double-click `launch-macos.command`. If macOS blocks it, control-click
   the file, choose **Open**, and confirm.
4. Keep the command window open while using the app. Press Ctrl+C there to stop it.

The package includes its local server and conversion runtime. You do not need
Node.js, Python, Go, or an internet connection to run it; a modern browser is
required.

## Convert scores

- Convert `.bmw` and `.bww` files, including whole directory trees.
- Download separate ABC files or combine tunes into one ABC collection.
- Consolidate duplicate tunes before downloading.
- View and edit ABC notation with a live score, metronome, and moving beat marker.

## Build packages from source

This repository uses Node.js 24 and pnpm. To build the offline packages locally,
run:

```sh
pnpm install
pnpm --filter @workspace/bagpipe-abc-converter run package:offline
```

The build also requires Go and `zip`. Generated files are written to
`generated-artifacts/`.

See the [offline packaging workflow](.github/workflows/package-offline-converter.yaml)
for CI setup.
