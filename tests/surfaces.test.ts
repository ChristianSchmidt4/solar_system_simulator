import { describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG } from '../engine/src/index.js';
import { RING_TEXTURES, SURFACE_TEXTURES } from '../src/simulation/surfaces';
import { BODIES } from '../src/simulation/bodies';

describe('SURFACE_TEXTURES', () => {
  it('verweist nur auf Körper mit Eigenrotation im Katalog', () => {
    for (const id of Object.keys(SURFACE_TEXTURES)) {
      expect(DEFAULT_CATALOG.get(id)?.rotation, id).toBeDefined();
    }
  });

  it('nutzt https-URLs, data-URLs oder lokale Pfade', () => {
    for (const [id, texture] of Object.entries(SURFACE_TEXTURES)) {
      const isLocal = texture.url.startsWith(import.meta.env.BASE_URL);
      expect(isLocal || ['https:', 'data:'].includes(new URL(texture.url).protocol), id).toBe(true);
      expect(texture.source.length, id).toBeGreaterThan(10);
    }
  });

  it('enthält Erde und Mond', () => {
    expect(SURFACE_TEXTURES['399']).toBeDefined();
    expect(SURFACE_TEXTURES['301']).toBeDefined();
  });

  it('hängt an den Mond eine https-Höhenkarte', () => {
    expect(new URL(SURFACE_TEXTURES['301']!.bump!).protocol).toBe('https:');
  });

  it('verknüpft Ringtexturen nur mit Körpern, die Ringradien haben', () => {
    for (const id of Object.keys(RING_TEXTURES)) {
      expect(BODIES.find((b) => b.id === id)?.ringRadii, id).toBeDefined();
      expect(new URL(RING_TEXTURES[id]!.color).protocol, id).toBe('https:');
    }
  });

  it('gibt nur Körper mit W₀ eine Textur, weil sonst der Nullmeridian fehlt', () => {
    for (const id of Object.keys(SURFACE_TEXTURES)) {
      expect(DEFAULT_CATALOG.get(id)!.rotation!.w0Deg, id).toBeDefined();
    }
  });
});
