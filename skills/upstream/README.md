# Upstream Agent Skills — Import Manifest

Imported on 2026-12-26 from GitHub and installed as personal skills (Plugin Hub), so every future session can route to them.

## Sources

| Repo | Stars | License | Content imported |
|---|---|---|---|
| [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) | ~1.2k | MIT | 28 three.js graphics skills (atmosphere, bloom, camera direction, color grading, image pipeline, lighting/GI, parallax occlusion, precipitation, procedural animation/architecture/fields/geometry/materials/planets/vegetation/vfx, raymarched space, reference reading, SSAO, shadows, skill router, spectral ocean, temporal stability/surfaces, terrain, visual validation, volumetric clouds, water optics) |
| [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | ~18k | Apache-2.0 (+NOTICE) | web-engines: threejs-scene-setup, threejs-materials-lighting, threejs-gltf-loading (+ phaser-core, phaser-arcade-physics, pixijs-rendering); disciplines: ai-behavior-trees-utility-ai, game-ai, audio-design, camera-systems, game-feel, game-ui-ux, input-systems, level-design, performance-optimization, physics-tuning, procedural-gen, save-systems, shader-programming, dialogue-systems, create-game-assets, game-visuals |

## Installed personal skills

| Skill id | Version | Package |
|---|---|---|
| `threejs-awesome-graphics_d88ce69a-6df2-362c-8d75-72337e0451e7` | 1.0.0 | router + 28 graphics skills (markdown) + MIT LICENSE |
| `threejs-web-engines_64a4d79e-8e4a-3817-b3f4-c393668ba0fa` | 1.0.0 | router + 6 web-engine skills + Apache LICENSE/NOTICE |
| `gamedev-disciplines_d0d30e4a-84c7-3c77-8c3f-525ba97e39d2` | 1.0.0 | router + 17 discipline agents + Apache LICENSE/NOTICE |

Full markdown content and license copies live inside those installed skill packages (and in the session workspace clone `upstream-skills/`). Binary assets (LUT `.exr`/`.bin`, example-gallery images) were NOT copied — fetch them from the source repos when a skill explicitly requires them.

## How we use them

- Graphics quality work (M1v-style passes, M7 polish): route via `threejs-awesome-graphics`.
- Renderer/asset pipeline work: `threejs-web-engines`.
- Per-system specialist work (AI, audio, UI/UX, saves, performance, shaders...): `gamedev-disciplines` — one discipline agent per increment.
- Project-specific rules stay in `skills/bannerlord-game-agent/` (push-after-every-increment, verify-before-push).
