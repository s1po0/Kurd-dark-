# Asset & library credits

All bundled assets are CC0-1.0 (public domain). Binaries are not committed; `scripts/fetch-assets.mjs`
downloads them at build time from the pinned URLs in `scripts/assets-manifest.json` and verifies sha256.

## Textures (Poly Haven — CC0-1.0)
- aerial_grass_rock, brown_mud_02, rock_face (terrain PBR; splat layering planned for M13)
- castle_wall_slates, castle_brick_07 (castle/town masonry)
- white_plaster_02, wood_planks, clay_roof_tiles_02 (houses)
1k JPG sets: diffuse / normal (OpenGL) / roughness.

## Characters (CC0-1.0 generated data)
- `char/body.glb`, `char/hair.glb`: derived from the MakeHuman "system assets" CC0 pack
  (base mesh, macro/detail targets, rig, weights, skin, eyes, brows, lashes, teeth, tongue, hair),
  via the CC0 `output/` GLBs of github.com/kblood/CharacterCreator (master).
  Only the CC0 **data** is used; no GPL code from that repository is copied into this game.
- Plate armor (cuirass, fauld, pauldrons, gorget) and cloth kit (tunic, belt, sleeves, hose, boots):
  original procedural geometry parented to the rig bones (`src/view/characters.ts`).
  The Stuffin3D "knight-breastplate" CC0 GLB was evaluated and **rejected**: the mesh renders as
  fragmented shards (broken surface), failing the realistic-medieval bar.

## Trees
- Baked at build time by our own recursive branch/leaf-card generator (`scripts/tree-bake.html`,
  driven by `scripts/bake-trees.mjs`). EZ-Tree (MIT) was evaluated first but its canvas-texture
  path fails in headless CI; the shipped generator is original code, seeded and deterministic.

## Grass / terrain shading techniques
- Billboard grass chunking/LOD/wind technique after "How to Make The Fluffiest Grass With Three.js"
  (codrops, Ebenezer; github.com/thebenezer/FluffyGrass, MIT) — reimplemented in TypeScript here.
- Texture no-tile after Inigo Quilez; detail normal blending after Stephen Hill (selfshadow.com).

## Libraries
- three.js (MIT), three-mesh-bvh (MIT), @gltf-transform/cli (MIT), playwright-core (Apache-2.0).
