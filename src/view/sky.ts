import * as THREE from 'three';

export function createSky(_legacySunDir?: THREE.Vector3): THREE.Mesh {
  const geo = new THREE.SphereGeometry(480, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSun: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
      uDay: { value: 1 },
      uDusk: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uSun;
      uniform float uDay;
      uniform float uDusk;
      varying vec3 vDir;
      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 zenith = mix(vec3(0.012, 0.02, 0.045), vec3(0.33, 0.52, 0.76), uDay);
        vec3 horizon = mix(vec3(0.05, 0.07, 0.11), vec3(0.86, 0.81, 0.70), uDay);
        horizon = mix(horizon, vec3(0.98, 0.48, 0.22), uDusk * 0.85 * max(1.0 - h * 1.6, 0.0));
        zenith = mix(zenith, vec3(0.18, 0.2, 0.35), uDusk * 0.35);
        vec3 col = mix(horizon, zenith, pow(h, 0.55));
        if (d.y < 0.0) col = mix(horizon, mix(vec3(0.03, 0.04, 0.06), vec3(0.78, 0.74, 0.64), uDay), min(-d.y * 3.0, 1.0));
        float sd = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sd, 400.0) * 2.2 * uDay;
        col += vec3(0.95, 0.78, 0.5) * pow(sd, 10.0) * 0.14 * uDay;
        col += vec3(0.9, 0.5, 0.25) * pow(sd, 6.0) * 0.35 * uDusk;
        float night = 1.0 - uDay;
        float md = max(dot(d, -uSun), 0.0);
        col += vec3(0.7, 0.78, 0.9) * pow(md, 900.0) * 1.4 * night;
        col += vec3(0.35, 0.42, 0.55) * pow(md, 20.0) * 0.12 * night;
        if (night > 0.05 && d.y > 0.02) {
          vec3 cell = floor(d * 220.0);
          float s = hash3(cell);
          float star = step(0.9975, s);
          vec3 f = fract(d * 220.0) - 0.5;
          star *= 1.0 - smoothstep(0.0, 0.35, length(f));
          float tw = 0.6 + 0.4 * hash3(cell + 7.0);
          col += vec3(0.9, 0.95, 1.0) * star * tw * night * smoothstep(0.02, 0.2, d.y);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
