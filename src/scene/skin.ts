import * as THREE from 'three';

export type SkinnedMaterial = THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;

const WHITE = new THREE.Color(0xffffff);

/**
 * Umschaltbare Textur eines Materials. Ohne Textur (oder bei ausgeschalteter Anzeige) gelten Vollfarbe
 * und Deckkraft wie zuvor. Die Textur wird erst gesetzt, wenn sie geladen ist.
 */
export class Skin {
  private map: THREE.Texture | null = null;
  private alphaMap: THREE.Texture | null = null;
  private bumpMap: THREE.Texture | null = null;
  private textured = true;
  private readonly plainColor: THREE.Color;

  constructor(
    private readonly material: SkinnedMaterial,
    private readonly plainOpacity = 1,
  ) {
    this.plainColor = material.color.clone();
  }

  setMap(map: THREE.Texture): void {
    this.map = map;
    this.apply();
  }

  setAlphaMap(alphaMap: THREE.Texture): void {
    this.alphaMap = alphaMap;
    this.apply();
  }

  setBumpMap(bumpMap: THREE.Texture): void {
    this.bumpMap = bumpMap;
    this.apply();
  }

  setTextured(textured: boolean): void {
    this.textured = textured;
    this.apply();
  }

  private apply(): void {
    const on = this.textured && this.map !== null;
    this.material.map = on ? this.map : null;
    this.material.alphaMap = on ? this.alphaMap : null;
    if (this.material instanceof THREE.MeshStandardMaterial) {
      this.material.bumpMap = on ? this.bumpMap : null;
      this.material.needsUpdate = true;
    }
    this.material.color.copy(on ? WHITE : this.plainColor);
    this.material.opacity = on ? 1 : this.plainOpacity;
    this.material.needsUpdate = true;
  }
}
