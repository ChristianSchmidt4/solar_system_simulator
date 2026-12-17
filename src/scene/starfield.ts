import * as THREE from 'three';

const SKY_RADIUS = 100000;

export function createStarfield(count: number): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    positions[i * 3] = s * Math.cos(theta) * SKY_RADIUS;
    positions[i * 3 + 1] = u * SKY_RADIUS;
    positions[i * 3 + 2] = s * Math.sin(theta) * SKY_RADIUS;

    const brightness = 0.08 + 0.92 * Math.random() ** 3;
    colors[i * 3] = brightness;
    colors[i * 3 + 1] = brightness;
    colors[i * 3 + 2] = brightness * (0.9 + Math.random() * 0.1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 1.5,
    sizeAttenuation: false,
    vertexColors: true,
  });

  return new THREE.Points(geometry, material);
}
