import * as THREE from 'three';
import {
  constellationDirection,
  equatorialDirectionScene,
  starBrightness,
  starPointSize,
  type ConstellationRecord,
  type StarRecord,
} from '../simulation/sky';

const SKY_RADIUS = 100000;
const SKY_LABEL_RADIUS = SKY_RADIUS * 0.9;

const STAR_VERTEX_SHADER = `
attribute float size;
attribute float brightness;
uniform float pixelRatio;
varying float vBrightness;
void main() {
  vBrightness = brightness;
  gl_PointSize = size * pixelRatio;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const STAR_FRAGMENT_SHADER = `
varying float vBrightness;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  float aa = fwidth(d);
  float core = 1.0 - smoothstep(0.12 - aa, 0.12 + aa, d);
  float halo = (1.0 - smoothstep(0.5 - aa, 0.5 + aa, d)) * 0.5;
  float alpha = (core + halo) * vBrightness;
  gl_FragColor = vec4(vec3(0.9, 0.93, 1.0), min(alpha, 1.0));
}
`;

/** Sterne auf der Himmelskugel. Die Punktgröße ist in Pixeln, die Form wird im Shader weich gezeichnet. */
export function createStarfield(stars: readonly StarRecord[], pixelRatio: number): THREE.Points {
  const positions = new Float32Array(stars.length * 3);
  const sizes = new Float32Array(stars.length);
  const brightnesses = new Float32Array(stars.length);

  stars.forEach(([ra, dec, mag], i) => {
    const d = equatorialDirectionScene(ra, dec);
    positions[i * 3] = d.x * SKY_RADIUS;
    positions[i * 3 + 1] = d.y * SKY_RADIUS;
    positions[i * 3 + 2] = d.z * SKY_RADIUS;
    sizes[i] = starPointSize(mag);
    brightnesses[i] = starBrightness(mag);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('brightness', new THREE.BufferAttribute(brightnesses, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX_SHADER,
    fragmentShader: STAR_FRAGMENT_SHADER,
    uniforms: { pixelRatio: { value: pixelRatio } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  return new THREE.Points(geometry, material);
}

/** Linien aller Sternbilder als Liniensegmente auf der Himmelskugel. */
export function createConstellationLines(constellations: readonly ConstellationRecord[]): THREE.LineSegments {
  const positions: number[] = [];
  for (const { lines } of constellations) {
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        for (const [ra, dec] of [line[i - 1], line[i]]) {
          const d = equatorialDirectionScene(ra, dec);
          positions.push(d.x * SKY_RADIUS, d.y * SKY_RADIUS, d.z * SKY_RADIUS);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xc8b464,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  return new THREE.LineSegments(geometry, material);
}

/** Position des Sternbild-Namens auf der Himmelskugel, knapp innerhalb des Radius. */
export function constellationLabelPosition(constellation: ConstellationRecord): THREE.Vector3 {
  const d = constellationDirection(constellation.lines);
  return new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(SKY_LABEL_RADIUS);
}
