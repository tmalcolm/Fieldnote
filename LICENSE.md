# Fieldnote license

## GNU GPL 3.0 or later

## Scope and third-party components

The GNU GPL 3.0 or later license above applies to Fieldnote's original code. It does not replace
or relicense third-party code, data, fonts, or other assets listed below. Keep
each component's original copyright and license notices when redistributing it.

Fieldnote bundles the `bww_abc` converter, which is licensed under
GPL-3.0-or-later. Its package metadata also declares the converter package as
GPL-3.0-or-later. Redistribution of the
combined application must comply with the converter's GPL terms as well as the
other licenses listed here. This file is a license notice, not legal advice.

| Component | Attribution | License and included notice |
| --- | --- | --- |
| `bww_abc` converter | From [bww-abc](https://github.com/eeferg/bww-abc), based on `bww2abc.js` by Jean-François Moine | [GPL-3.0-or-later](https://spdx.org/licenses/GPL-3.0-or-later.html); full text: `artifacts/bagpipe-abc-converter/public/converter/LICENSE` |
| Piobaireachd token data in `bww-tokens.json` | Derived from token tables by the [BWW format specification contributors](https://github.com/andyrblank/bww-format-spec); adapted to ABC pitch notation | [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/) |
| abcjs score renderer | Paul Rosen and Gregory Dyke; [abcjs project](https://github.com/paulrosen/abcjs) | [MIT](https://spdx.org/licenses/MIT.html); full text: `artifacts/bagpipe-abc-converter/offline/third-party/abcjs-MIT.txt` |
| Pyodide runtime | [Pyodide project](https://github.com/pyodide/pyodide) | [MPL-2.0](https://spdx.org/licenses/MPL-2.0.html); full text: `artifacts/bagpipe-abc-converter/offline/third-party/MPL-2.0.txt` |
| Python standard library in Pyodide | Python Software Foundation | [PSF-2.0](https://spdx.org/licenses/PSF-2.0.html); full text: `artifacts/bagpipe-abc-converter/offline/third-party/Python-PSF-2.0.txt` |
| Emscripten runtime components in Pyodide | Emscripten project | [MIT](https://spdx.org/licenses/MIT.html); full text: `artifacts/bagpipe-abc-converter/offline/third-party/Emscripten-MIT.txt` |
| Go standard library in the offline local-server binaries | Go Authors | [BSD-3-Clause](https://github.com/golang/go/blob/master/LICENSE); the offline server uses no external Go modules |
| Manrope, Newsreader, and DM Mono fonts | Font notices are included with the font assets | [SIL Open Font License 1.1](https://openfontlicense.org/); texts: `artifacts/bagpipe-abc-converter/public/fonts/OFL-*.txt` |

The offline bundle also includes the full license notices above in its
`licenses/`, `third-party/`, `site/converter/`, and `site/fonts/` directories.

