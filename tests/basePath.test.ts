import { describe, expect, it } from 'vitest';
import { BASE_ENV_VAR, horizonsProxyPath, normalizeBase } from '../src/simulation/basePath';

describe('APP_BASE', () => {
  it('ist die Umgebungsvariable, die Vite und Vitest lesen', () => {
    expect(BASE_ENV_VAR).toBe('APP_BASE');
  });
});

describe('normalizeBase', () => {
  it('nutzt ohne Angabe den Root', () => {
    expect(normalizeBase(undefined)).toBe('/');
    expect(normalizeBase('')).toBe('/');
    expect(normalizeBase('/')).toBe('/');
  });

  it('ergänzt Schrägstriche am Anfang und Ende', () => {
    expect(normalizeBase('/solar_system_simulator/')).toBe('/solar_system_simulator/');
    expect(normalizeBase('solar_system_simulator')).toBe('/solar_system_simulator/');
    expect(normalizeBase('/solar_system_simulator')).toBe('/solar_system_simulator/');
  });
});

describe('horizonsProxyPath', () => {
  it('liegt unter dem Root direkt am Origin', () => {
    expect(horizonsProxyPath('/')).toBe('/horizons-api');
  });

  it('liegt unter einem Unterpfad im Basispfad', () => {
    expect(horizonsProxyPath('/solar_system_simulator/')).toBe('/solar_system_simulator/horizons-api');
  });
});
