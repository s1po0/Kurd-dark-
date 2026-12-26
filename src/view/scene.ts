import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

export interface SceneBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  moon: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  resize: () => void;
  dispose: () => void;
}

export function createScene(container: HTMLElement): SceneBundle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9c7a0, 110, 430);

  const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.5, 700);
  camera.position.set(0, 60, 60);
  camera.lookAt(0, 0, 0);

  const sun = new THREE.DirectionalLight(0xffe6c4, 3.2);
  sun.position.set(70, 110, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -75;
  sun.shadow.camera.right = 75;
  sun.shadow.camera.top = 75;
  sun.shadow.camera.bottom = -75;
  sun.shadow.camera.far = 350;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);
  const moon = new THREE.DirectionalLight(0x9db8dd, 0);
  moon.castShadow = false;
  scene.add(moon);
  scene.add(moon.target);
  const ambient = new THREE.AmbientLight(0xbfd4e8, 0.22);
  scene.add(ambient);
  const hemi = new THREE.HemisphereLight(0xcfe4f5, 0x6b5a42, 0.3);
  scene.add(hemi);

  const sky = new Sky();
  sky.scale.setScalar(450000);
  const u = sky.material.uniforms;
  u.turbidity.value = 6;
  u.rayleigh.value = 1.8;
  u.mieCoefficient.value = 0.004;
  u.mieDirectionalG.value = 0.85;
  const sunDir = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 14);
  const theta = THREE.MathUtils.degToRad(155);
  sunDir.setFromSphericalCoords(1, phi, theta);
  u.sunPosition.value.copy(sunDir);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(sky);
  scene.environment = pmrem.fromScene(envScene).texture;
  pmrem.dispose();

  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);

  const dispose = () => {
    window.removeEventListener('resize', resize);
    renderer.dispose();
    renderer.domElement.remove();
  };

  return { renderer, scene, camera, sun, moon, hemi, ambient, resize, dispose };
}
