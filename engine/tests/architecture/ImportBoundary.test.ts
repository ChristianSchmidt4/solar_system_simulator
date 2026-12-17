import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ENGINE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ALLOWED_BARE_SPECIFIERS = /^(node:|vitest$)/;
const IMPORT_PATTERN =
  /(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return listSourceFiles(path);
    }
    return /\.(ts|js|mjs)$/.test(entry) ? [path] : [];
  });
}

function specifiersOf(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(IMPORT_PATTERN)].map((match) => match[1] ?? match[2] ?? match[3] ?? '');
}

function isInsideEngine(path: string): boolean {
  const rel = relative(ENGINE_DIR, path);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function collectViolations(): string[] {
  const violations: string[] = [];
  for (const file of [...listSourceFiles(join(ENGINE_DIR, 'src')), ...listSourceFiles(join(ENGINE_DIR, 'tests'))]) {
    const location = relative(ENGINE_DIR, file);
    for (const specifier of specifiersOf(file)) {
      if (specifier.startsWith('.')) {
        if (!isInsideEngine(resolve(dirname(file), specifier))) {
          violations.push(`${location} importiert "${specifier}" von außerhalb von engine/`);
        }
      } else if (!ALLOWED_BARE_SPECIFIERS.test(specifier)) {
        violations.push(`${location} importiert das Paket "${specifier}"`);
      }
    }
  }
  return violations;
}

describe('Engine-Grenze', () => {
  it('importiert nichts außerhalb von engine/ und keine Fremdpakete', () => {
    expect(collectViolations()).toEqual([]);
  });
});
