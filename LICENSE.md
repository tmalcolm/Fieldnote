# Fieldnote license

## MIT License

Copyright (c) 2026 Fieldnote contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Scope and third-party components

The MIT License above applies to Fieldnote's original code. It does not replace
or relicense third-party code, data, fonts, or other assets listed below. Keep
each component's original copyright and license notices when redistributing it.

Fieldnote bundles the `bww_abc` converter, which is licensed under
GPL-3.0-or-later. Its package metadata also declares the converter package as
GPL-3.0-or-later. The MIT notice for Fieldnote's original code does not make
the combined application an MIT-only distribution; redistribution of the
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

## JavaScript, build, and test dependency license inventory

The following package names and license identifiers come from the installed
dependency graph for `@workspace/bagpipe-abc-converter`, including its
development and transitive dependencies. Exact versions are recorded in
`pnpm-lock.yaml`. Package authors' notices remain authoritative. License names
link to their standard texts where available.

The maintainer toolchain also uses TypeScript 5.9.3 ([Apache-2.0](https://spdx.org/licenses/Apache-2.0.html))
and Go to build the local offline server. Node.js, pnpm, and `zip` are build-only
tools; they are not included in the user downloads.

### MIT

[MIT](https://spdx.org/licenses/MIT.html):

@babel/code-frame, @babel/compat-data, @babel/core, @babel/generator,
@babel/helper-compilation-targets, @babel/helper-globals,
@babel/helper-module-imports, @babel/helper-module-transforms,
@babel/helper-plugin-utils, @babel/helper-string-parser,
@babel/helper-validator-identifier, @babel/helper-validator-option,
@babel/helpers, @babel/parser, @babel/plugin-transform-react-jsx-self,
@babel/plugin-transform-react-jsx-source, @babel/runtime, @babel/template,
@babel/traverse, @babel/types, @date-fns/tz, @esbuild/linux-x64,
@floating-ui/core, @floating-ui/dom, @floating-ui/react-dom,
@floating-ui/utils, @hookform/resolvers, @jridgewell/gen-mapping,
@jridgewell/remapping, @jridgewell/resolve-uri, @jridgewell/sourcemap-codec,
@jridgewell/trace-mapping, @radix-ui/number, @radix-ui/primitive,
@radix-ui/react-accordion, @radix-ui/react-alert-dialog,
@radix-ui/react-arrow, @radix-ui/react-aspect-ratio, @radix-ui/react-avatar,
@radix-ui/react-checkbox, @radix-ui/react-collapsible,
@radix-ui/react-collection, @radix-ui/react-compose-refs,
@radix-ui/react-context, @radix-ui/react-context-menu,
@radix-ui/react-dialog, @radix-ui/react-direction,
@radix-ui/react-dismissable-layer, @radix-ui/react-dropdown-menu,
@radix-ui/react-focus-guards, @radix-ui/react-focus-scope,
@radix-ui/react-hover-card, @radix-ui/react-id, @radix-ui/react-label,
@radix-ui/react-menu, @radix-ui/react-menubar,
@radix-ui/react-navigation-menu, @radix-ui/react-popover,
@radix-ui/react-popper, @radix-ui/react-portal, @radix-ui/react-presence,
@radix-ui/react-primitive, @radix-ui/react-progress,
@radix-ui/react-radio-group, @radix-ui/react-roving-focus,
@radix-ui/react-scroll-area, @radix-ui/react-select,
@radix-ui/react-separator, @radix-ui/react-slider, @radix-ui/react-slot,
@radix-ui/react-switch, @radix-ui/react-tabs, @radix-ui/react-toast,
@radix-ui/react-toggle, @radix-ui/react-toggle-group,
@radix-ui/react-tooltip, @radix-ui/react-use-callback-ref,
@radix-ui/react-use-controllable-state, @radix-ui/react-use-effect-event,
@radix-ui/react-use-is-hydrated, @radix-ui/react-use-layout-effect,
@radix-ui/react-use-previous, @radix-ui/react-use-rect,
@radix-ui/react-use-size, @radix-ui/react-visually-hidden, @radix-ui/rect,
@rolldown/pluginutils, @rollup/rollup-linux-x64-gnu,
@tabby_ai/hijri-converter, @tailwindcss/node, @tailwindcss/oxide,
@tailwindcss/oxide-linux-x64-gnu, @tailwindcss/oxide-wasm32-wasi,
@tailwindcss/typography, @tailwindcss/vite, @tanstack/query-core,
@tanstack/react-query, @types/babel__core, @types/babel__generator,
@types/babel__template, @types/babel__traverse, @types/d3-array,
@types/d3-color, @types/d3-ease, @types/d3-interpolate, @types/d3-path,
@types/d3-scale, @types/d3-shape, @types/d3-time, @types/d3-timer,
@types/emscripten, @types/estree, @types/node, @types/react,
@types/react-dom, @vitejs/plugin-react, abcjs, aria-hidden, browserslist,
clsx, cmdk, convert-source-map, cssesc, csstype, date-fns,
date-fns-jalali, debug, decimal.js-light, detect-node-es, dom-helpers,
embla-carousel, embla-carousel-react, embla-carousel-reactive-utils,
enhanced-resolve, esbuild, escalade, eventemitter3, fast-equals, fdir,
fflate, framer-motion, gensync, get-nonce, input-otp, jiti, js-tokens,
jsesc, json5, lodash, loose-envify, magic-string, modern-screenshot,
motion-dom, motion-utils, ms, nanoid, next-themes, node-releases,
object-assign, picomatch, postcss, postcss-selector-parser, prop-types,
react, react-day-picker, react-dom, react-hook-form, react-icons, react-is,
react-refresh, react-remove-scroll, react-remove-scroll-bar,
react-resizable-panels, react-smooth, react-style-singleton, recharts,
recharts-scale, regexparam, rollup, scheduler, sonner, tailwind-merge,
tailwindcss, tapable, tiny-invariant, tinyglobby, tsx, tw-animate-css,
undici-types, update-browserslist-db, use-callback-ref, use-sidecar,
use-sync-external-store, util-deprecate, vaul, vite, ws, zod

### Apache-2.0

[Apache-2.0](https://spdx.org/licenses/Apache-2.0.html):
@playwright/test, baseline-browser-mapping, class-variance-authority,
detect-libc, playwright, playwright-core.

### CC-BY-4.0

[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/): caniuse-lite.

### ISC

[ISC](https://spdx.org/licenses/ISC.html): d3-array, d3-color, d3-format,
d3-interpolate, d3-path, d3-scale, d3-shape, d3-time, d3-time-format,
d3-timer, electron-to-chromium, internmap, lru-cache, lucide-react,
picocolors, semver, yallist, yaml.

### BSD-3-Clause

[BSD-3-Clause](https://spdx.org/licenses/BSD-3-Clause.html): d3-ease,
react-transition-group, source-map-js.

### BlueOak-1.0.0

[BlueOak-1.0.0](https://spdx.org/licenses/BlueOak-1.0.0.html): graceful-fs.

### MPL-2.0

[MPL-2.0](https://spdx.org/licenses/MPL-2.0.html): lightningcss,
lightningcss-linux-x64-gnu, pyodide.

### 0BSD

[0BSD](https://spdx.org/licenses/0BSD.html): tslib.

### MIT AND ISC

The `victory-vendor` package is declared under both
[MIT](https://spdx.org/licenses/MIT.html) and
[ISC](https://spdx.org/licenses/ISC.html); comply with both notices.

### Unlicense

[Unlicense](https://spdx.org/licenses/Unlicense.html): wouter.

### License metadata not declared

The installed package metadata did not declare a license for these
development-time Vite plugins. Their license terms should be verified with
their maintainers before redistributing those plugin packages:

- `@replit/vite-plugin-cartographer`
- `@replit/vite-plugin-dev-banner`
- `@replit/vite-plugin-runtime-error-modal`

This inventory reflects the current lockfile's package metadata; regenerate or
review it whenever dependencies change. For the converter's detailed
attribution, see `artifacts/bagpipe-abc-converter/public/converter/NOTICE.txt`.
