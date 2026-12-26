import * as THREE from 'three';

export function createSky(sunDir: THREE.Vector3): THREE.Mesh {
  const geo = new THREE.SphereGeometry(480, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSun: { value: sunDir.clone().normalize() },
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
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 zenith = vec3(0.33, 0.52, 0.76);
        vec3 horizon = vec3(0.86, 0.81, 0.70);
        vec3 col = mix(horizon, zenith, pow(h, 0.55));
        if (d.y < 0.0) col = mix(horizon, vec3(0.78, 0.74, 0.64), min(-d.y * 3.0, 1.0));
        float sd = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sd, 400.0) * 2.2;
        col += vec3(0.95, 0.78, 0.5) * pow(sd, 10.0) * 0.14;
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
