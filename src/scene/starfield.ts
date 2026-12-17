import * as THREE from 'three';
import { celestialAxesScene } from '../simulation/sky';

const SKY_RADIUS = 100000;
const SKY_SEGMENTS = 64;
export const SKY_TEXTURE_URL =
  'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/galaxy_starfield.png';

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

/**
 * Himmelskugel mit äquirektangularer Sternkarte, im Äquatorsystem ausgerichtet: oben ist der Himmelsnordpol,
 * u = 0 liegt am Frühlingspunkt. Die Kugel liegt innen, ihre Rückseiten sind sichtbar, damit die Kamera
 * aus jeder Richtung hineinschaut. Ohne Depth-Schreiben bleibt sie hinter allem.
 */
export function createSkyDome(url: string): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(SKY_RADIUS, SKY_SEGMENTS, SKY_SEGMENTS / 2);
  const { pole, equinox } = celestialAxesScene();
  const colX = new THREE.Vector3(-equinox.x, -equinox.y, -equinox.z);
  const colY = new THREE.Vector3(pole.x, pole.y, pole.z);
  const colZ = new THREE.Vector3().crossVectors(colX, colY);
  const orientation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(colX, colY, colZ));
  const material = new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    color: 0xffffff,
  });
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  loader.load(url, (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    material.map = map;
    material.needsUpdate = true;
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.quaternion.copy(orientation);
  mesh.renderOrder = -1;
  return mesh;
}
