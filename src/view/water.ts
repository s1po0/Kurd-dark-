import * as THREE from 'three';
import { WORLD_SIZE, WATER_LEVEL, HEIGHT_SCALE } from '../campaign/terrain';

export function createWater(): { mesh: THREE.Mesh; update: (t: number, day?: number) => void } {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 96, 96);
  geo.rotateX(-Math.PI / 2);

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
      uDeep: { value: new THREE.Color(0x1d4a6e) },
      uShallow: { value: new THREE.Color(0x3f7fa8) },
      uDay: { value: 1 },
    },
  ]);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.35 + uTime * 1.2) * 0.06
                + sin(p.z * 0.5 + uTime * 1.7) * 0.05
                + sin((p.x + p.z) * 0.22 + uTime * 0.9) * 0.04;
        p.y += w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uSun;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform float uDay;
      varying vec3 vWorld;
      void main() {
        float nx = cos(vWorld.x * 0.35 + uTime * 1.2) * 0.021
                 + cos((vWorld.x + vWorld.z) * 0.22 + uTime * 0.9) * 0.009;
        float nz = cos(vWorld.z * 0.5 + uTime * 1.7) * 0.025
                 + cos((vWorld.x + vWorld.z) * 0.22 + uTime * 0.9) * 0.009;
        vec3 n = normalize(vec3(-nx * 10.0, 1.0, -nz * 10.0));
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
        vec3 col = mix(uDeep, uShallow, 0.4 + 0.25 * n.x);
        vec3 skyRef = mix(vec3(0.05, 0.08, 0.12), vec3(0.74, 0.82, 0.88), uDay);
        col = mix(col, skyRef, fres * 0.5);
        vec3 h = normalize(uSun + viewDir);
        float spec = pow(max(dot(n, h), 0.0), 90.0);
        col += vec3(1.0, 0.95, 0.8) * spec * 1.1 * uDay;
        col *= 0.1 + 0.9 * uDay;
        col += vec3(0.02, 0.04, 0.07) * (1.0 - uDay);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL * HEIGHT_SCALE + 0.05;
  return {
    mesh,
    update: (t: number, day = 1) => {
      uniforms.uTime.value = t;
      uniforms.uDay.value = day;
    },
  };
}
