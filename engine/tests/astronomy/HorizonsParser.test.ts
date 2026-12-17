import { describe, expect, it } from 'vitest';
import {
  HorizonsApiError,
  HorizonsNoEphemerisError,
  HorizonsParseError,
  HorizonsTargetError,
} from '../../src/astronomy/HorizonsErrors.js';
import { extractResultText, parseHorizonsVectorResult } from '../../src/astronomy/HorizonsParser.js';
import { fixtures } from '../helpers.js';

const earthText = (): string => fixtures.all['399']!.result;

describe('HorizonsParser (aufgezeichnete Antworten)', () => {
  it('liest den Zustandsvektor der Erde bei J2000 zwischen $$SOE und $$EOE', () => {
    const table = parseHorizonsVectorResult(earthText(), '399');
    expect(table.timeScale).toBe('TDB');
    expect(table.targetId).toBe('399');
    expect(table.rows).toHaveLength(1);
    const row = table.rows[0]!;
    expect(row.julianDate).toBe(2451545);
    expect(row.calendarDate).toBe('A.D. 2000-Jan-01 12:00:00.0000');
    expect(row.position[0]).toBeCloseTo(-2.756674048281145e7, 3);
    expect(row.position[1]).toBeCloseTo(1.442790215207299e8, 2);
    expect(row.position[2]).toBeCloseTo(3.02506678288132e4, 6);
    expect(row.velocity[0]).toBeCloseTo(-29.78494749851088, 12);
    expect(row.velocity[1]).toBeCloseTo(-5.482119695478543, 12);
    expect(row.velocity[2]).toBeCloseTo(1.843295986780902e-5, 15);
  });

  it('kann jeden Körper des Katalogs parsen und prüft Ursprung und Bezugssystem', () => {
    for (const [id, entry] of Object.entries(fixtures.all)) {
      if (id === '_meta') continue;
      const table = parseHorizonsVectorResult(entry.result, id);
      expect(table.targetId).toBe(id);
      expect(table.rows[0]!.position.every(Number.isFinite)).toBe(true);
    }
  });

  it('liest mehrere Zeilen', () => {
    const text = earthText().replace('$$EOE', () => '2451546.000000000, A.D. 2000-Jan-02 12:00:00.0000, 1.0E+00, 2.0E+00, 3.0E+00, 4.0E-01, 5.0E-01, 6.0E-01,\n$$EOE');
    const table = parseHorizonsVectorResult(text, '399');
    expect(table.rows).toHaveLength(2);
    expect(table.rows[1]!.position).toEqual([1, 2, 3]);
    expect(table.rows[1]!.velocity).toEqual([0.4, 0.5, 0.6]);
  });

  it('erkennt die UT-Zeitskala', () => {
    const text = earthText().replace('JDTDB', 'JDUT ');
    expect(parseHorizonsVectorResult(text, '399').timeScale).toBe('UT');
  });

  it('lehnt unerwartetes Bezugssystem, Ursprung und Einheiten ab', () => {
    expect(() => parseHorizonsVectorResult(earthText().replace('Ecliptic of J2000.0', 'ICRF'), '399')).toThrow(/Bezugssystem/);
    expect(() =>
      parseHorizonsVectorResult(earthText().replace('Solar System Barycenter (0)', 'Sun (body center) (10)'), '399'),
    ).toThrow(/Ursprung/);
    expect(() => parseHorizonsVectorResult(earthText().replace('KM-S', 'AU-D'), '399')).toThrow(/Einheiten/);
  });

  it('lehnt nicht numerische und fehlende Werte ab', () => {
    expect(() => parseHorizonsVectorResult(earthText().replace('-2.756674048281145E+07', 'N.A.'), '399')).toThrow(HorizonsParseError);
    expect(() => parseHorizonsVectorResult(earthText().replace('-2.756674048281145E+07', 'NaN'), '399')).toThrow(HorizonsParseError);
    expect(() => parseHorizonsVectorResult(earthText().replace('-2.756674048281145E+07', ''), '399')).toThrow(HorizonsParseError);
    expect(() => parseHorizonsVectorResult(earthText().replace('-2.756674048281145E+07', 'Infinity'), '399')).toThrow(/Ungültiger Zahlenwert/);
  });

  it('lehnt Datenzeilen mit zu wenigen Spalten, leere Blöcke und fehlende Marker ab', () => {
    const [head, , tail] = earthText().split(/\$\$SOE|\$\$EOE/) as [string, string, string];
    expect(() => parseHorizonsVectorResult(`${head}$$SOE\n2451545.0, A.D., 1.0, 2.0\n$$EOE${tail}`, '399')).toThrow(/zu wenige Spalten/);
    expect(() => parseHorizonsVectorResult(`${head}$$SOE\n\n$$EOE${tail}`, '399')).toThrow(/keine Datenzeilen/);
    expect(() => parseHorizonsVectorResult(head, '399')).toThrow(HorizonsParseError);
    expect(() => parseHorizonsVectorResult(`${head}$$EOE\n$$SOE`, '399')).toThrow(HorizonsParseError);
  });

  it('lehnt fehlende Spalten ab', () => {
    expect(() => parseHorizonsVectorResult(earthText().replace('VZ,', 'QQ,'), '399')).toThrow(/VZ fehlt/);
  });
});

describe('Horizons-Fehlerantworten (aufgezeichnet)', () => {
  it('"No ephemeris for target" wird zu HorizonsNoEphemerisError', () => {
    const env = fixtures.errors.noEphemeris!;
    try {
      extractResultText(env, '401');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(HorizonsNoEphemerisError);
      expect((error as HorizonsNoEphemerisError).bodyId).toBe('401');
      expect((error as Error).message).toContain('1600');
    }
  });

  it('ungültige Ziele werden zu HorizonsTargetError', () => {
    expect(() => extractResultText(fixtures.errors.badTarget!, '999999')).toThrow(HorizonsTargetError);
  });

  it('andere Fehler werden zu HorizonsApiError', () => {
    expect(() => extractResultText(fixtures.errors.badTlist!, '399')).toThrow(HorizonsApiError);
  });

  it('fehlendes result-Feld ist ein Parse-Fehler', () => {
    expect(() => extractResultText({}, '399')).toThrow(HorizonsParseError);
    expect(() => extractResultText({ result: 42 }, '399')).toThrow(HorizonsParseError);
  });

  it('Antworten ohne Datenblock werden nicht als Daten behandelt', () => {
    expect(() => parseHorizonsVectorResult('Multiple major-bodies match string "X*"', '1')).toThrow(HorizonsApiError);
    expect(() => parseHorizonsVectorResult('irgendein Text', '1')).toThrow(/keinen Datenblock/);
  });
});
