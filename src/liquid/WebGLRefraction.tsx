import { useEffect } from 'react';
import * as THREE from 'three';

export function WebGLRefraction() {
  useEffect(() => {
    const canvas = document.getElementById('webgl-canvas') as HTMLCanvasElement;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec2 uMouse;
        void main() {
          vec2 uv = vUv;
          vec2 m = uMouse;
          float d = distance(uv, m);
          float wave = sin(d * 22.0 - uTime * 1.8) * 0.012 * (1.0 - smoothstep(0.0, 0.45, d));
          uv += wave;
          vec3 base = mix(vec3(0.03, 0.08, 0.18), vec3(0.12, 0.28, 0.48), uv.y + 0.1);
          base += 0.06 * sin(uv.x * 8.0 + uTime * 0.6);
          gl_FragColor = vec4(base, 0.55);
        }
      `,
    });
    scene.add(new THREE.Mesh(geo, mat));
    let t = 0;
    function loop() {
      t += 0.016;
      mat.uniforms.uTime.value = t;
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    }
    loop();
    const onMove = (e: PointerEvent) => {
      mat.uniforms.uMouse.value.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  return null;
}
