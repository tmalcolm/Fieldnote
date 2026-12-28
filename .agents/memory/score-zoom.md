---
name: Score zoom
description: Responsive score clipping and misleading scroll tests
---
Check the last staff at high zoom with a score that fits at 100%.
**Why:** abcjs responsive rendering sizes its clipping box via percentage padding relative to the parent, not its own width. A long tune can scroll several lines while the bottom half remains clipped.
**How to apply:** Compare the rendered SVG height with its container and verify the actual last beat is visible during playback.
