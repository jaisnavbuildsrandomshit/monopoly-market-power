# Notes of builder `bodies`, package C2 (from the collar down)

Python: $S/b3d/env/bin/python. `tools/characters/workshop.py <name> mode=clay,paint tag=.. out=..` renders a sheet straight from the parts (10 to 20 s). Old state: `old/`.

## Plan (texture set for clothes)
- One picture per person for all clothes: `<id>_cloth.webp` (R,G = normal x,y; B = shade), 2048 full, 1024 lite. One uv set: panels laid out without turning and at one scale,
  so the weave is laid on with the same uv times a constant and follows the grain of each panel.
- Vertex normals = smoothed form, the picture holds what is finer: folds from the cloth solve + seams, stitches, hems painted as height in panel space.
- Folds: cloth is cut on the standing body (arms down) and solved while the body moves into the seat, so it creases where it really bends.
