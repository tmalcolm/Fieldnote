# Fieldnote

Fieldnote is an ABC score viewer and notation editor that also converts Bagpipe Music Writer `.bmw` and `.bww` scores to ABC. Fieldnote processes scores entirely in your browser and does not upload them. Fieldnote is built with an embedded web server so it runs locally inside your web browser. Fieldnote also includes a Library feature - users on the same local network can access Library files on their own device without installing the application so viewing scores in a group setting is frictionless.

## Download the offline app

Open the [releases page](https://github.com/tmalcolm/Fieldnote/releases) and download the latest ZIP package: 

- Windows x64 ZIP — artifact name: `fieldnote-windows.zip`
- macOS ZIP — artifact name: `fieldnote-macos.zip`

## Run the downloaded app

1. Download the Windows or macOS artifact and extract it.
2. On Windows, double-click `launch-windows.bat`. If Smart App blocks it, right click the file, select Properties, on the General tab check Unblock in the Security section at the bottom of the tab.
3. On macOS, double-click `launch-macos.command`. If macOS blocks it, control-click
   the file, choose **Open**, and confirm.
4. Keep the command window open while using the app. Press Ctrl+C there to stop it.

The package includes its local server and conversion runtime. You do not need
Node.js, Python, Go, or an internet connection to run it; a modern browser is
the only requirement.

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
