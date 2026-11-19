// ==============================================================================
// PRUEBAS UNITARIAS: CÁLCULOS Y REGLAS DE NEGOCIO COMERCIAL
// Archivo: fronted/src/modules/comercial/__tests__/orderCalculations.test.ts
// ==============================================================================

import { describe, it, expect } from 'vitest';
import {
  createOrderLine,
  calculateCagesFromBirds,
  calculateBirdsFromCages,
  updateOrderLineState,
  summarizeOrderLines,
  formatDateDisplay,
  OrderLineDraft,
} from '../utils/orderCalculations';
import {
  MIN_DENSITY,
  MIN_DENSITY_MACHO,
  MIN_DENSITY_HEMBRA,
  MAX_DENSITY,
  DEFAULT_ZONE_DENSITIES,
  resolveZoneDensity,
  clampDensity,
  computeCages,
  getMinDensityForSex,
} from '@/types/comercial';
import { sanitizePeruCoordinates } from '@/modules/gerencia/components/gps/gpsRoutesData';

describe('orderCalculations: Creación e inicialización de líneas', () => {
  it('debe inicializar una línea para MACHO con densidad mínima 8 y cálculo automático de pollos', () => {
    const line = createOrderLine('MACHO', 8);
    expect(line.sexPreference).toBe('MACHO');
    expect(line.densityStr).toBe('8');
    expect(line.cagesStr).toBe('38');
    expect(line.birdsStr).toBe('304'); // 38 jabas * 8 aves/jaba = 304
    expect(line.minWeightStr).toBe('');
    expect(line.maxWeightStr).toBe('');
    expect(line.lastEdited).toBe('cages');
  });

  it('debe inicializar una línea para HEMBRA con densidad mínima 10 y cálculo automático de pollos', () => {
    const line = createOrderLine('HEMBRA', 10);
    expect(line.sexPreference).toBe('HEMBRA');
    expect(line.densityStr).toBe('10');
    expect(line.cagesStr).toBe('30');
    expect(line.birdsStr).toBe('300'); // 30 jabas * 10 aves/jaba = 300
    expect(line.minWeightStr).toBe('2.15');
    expect(line.maxWeightStr).toBe('2.35');
    expect(line.lastEdited).toBe('cages');
  });

  it('debe respetar densidades mínimas: 8 para machos y 10 para hembras', () => {
    expect(getMinDensityForSex('MACHO')).toBe(8);
    expect(getMinDensityForSex('HEMBRA')).toBe(10);
    expect(MIN_DENSITY_MACHO).toBe(8);
    expect(MIN_DENSITY_HEMBRA).toBe(10);
  });
});

describe('orderCalculations: Fórmulas de conversión Aves <-> Jabas', () => {
  it('debe redondear hacia arriba (ceil) el número de jaulas necesarias', () => {
    // 301 pollos a densidad 8 = 37.625 -> 38 jaulas
    expect(calculateCagesFromBirds(301, 8)).toBe(38);
    // 300 pollos a densidad 8 = 37.5 -> 38 jaulas
    expect(calculateCagesFromBirds(300, 8)).toBe(38);
    // 320 pollos a densidad 8 = 40.0 -> 40 jaulas
    expect(calculateCagesFromBirds(320, 8)).toBe(40);
  });

  it('debe calcular las aves totales a partir del número de jaulas y densidad (cages * density)', () => {
    // 38 jaulas a 8 aves/jaula = 304 aves
    expect(calculateBirdsFromCages(38, 8)).toBe(304);
    // 40 jaulas a 10 aves/jaula = 400 aves
    expect(calculateBirdsFromCages(40, 10)).toBe(400);
  });

  it('debe respetar los límites operativos de densidad (MIN_DENSITY y MAX_DENSITY)', () => {
    // Densidad menor a 7 se acota a 7
    expect(calculateCagesFromBirds(70, 4)).toBe(10); // 70 / 7 = 10
    // Densidad mayor a 12 se acota a 12
    expect(calculateCagesFromBirds(120, 20)).toBe(10); // 120 / 12 = 10
  });

  it('debe devolver 0 cuando la cantidad de aves o jaulas es 0 o negativa', () => {
    expect(calculateCagesFromBirds(0, 8)).toBe(0);
    expect(calculateCagesFromBirds(-50, 8)).toBe(0);
    expect(calculateBirdsFromCages(0, 8)).toBe(0);
    expect(calculateBirdsFromCages(-10, 8)).toBe(0);
  });
});

describe('orderCalculations: Cálculo a partir de Jabas y Densidad', () => {
  const baseLine: OrderLineDraft = {
    id: 'test-1',
    birdsStr: '304',
    cagesStr: '38',
    densityStr: '8',
    sexPreference: 'MACHO',
    minWeightStr: '',
    maxWeightStr: '',
    notes: '',
    lastEdited: 'cages',
  };

  it('al modificar el Nro. de jabas, debe calcular los pollos automáticamente (jabas * densidad)', () => {
    const updated = updateOrderLineState(baseLine, 'cagesStr', '50', DEFAULT_ZONE_DENSITIES, 'METROPOLITANA');
    expect(updated.cagesStr).toBe('50');
    expect(updated.birdsStr).toBe('400'); // 50 * 8 = 400
    expect(updated.lastEdited).toBe('cages');
  });

  it('al modificar la densidad, debe calcular los pollos automáticamente (jabas * densidad)', () => {
    const updated = updateOrderLineState(baseLine, 'densityStr', '9', DEFAULT_ZONE_DENSITIES, 'METROPOLITANA');
    expect(updated.densityStr).toBe('9');
    expect(updated.birdsStr).toBe('342'); // 38 * 9 = 342
  });

  it('al cambiar el sexo a HEMBRA debe ajustar la densidad al mínimo de 10 si estaba en 8 y recalcular pollos', () => {
    const updated = updateOrderLineState(baseLine, 'sexPreference', 'HEMBRA', DEFAULT_ZONE_DENSITIES, 'METROPOLITANA');
    expect(updated.sexPreference).toBe('HEMBRA');
    // En METROPOLITANA la densidad sugerida para hembra es 11 (>= 10)
    expect(parseInt(updated.densityStr, 10)).toBeGreaterThanOrEqual(10);
    const densityVal = parseInt(updated.densityStr, 10);
    expect(updated.birdsStr).toBe(String(38 * densityVal));
    expect(updated.minWeightStr).toBe('2.15');
    expect(updated.maxWeightStr).toBe('2.35');
  });

  it('al cambiar el sexo a MACHO debe limpiar los pesos preferentes', () => {
    const hembraLine: OrderLineDraft = {
      ...baseLine,
      sexPreference: 'HEMBRA',
      densityStr: '10',
      birdsStr: '380',
      minWeightStr: '2.80',
      maxWeightStr: '3.10',
    };
    const updated = updateOrderLineState(hembraLine, 'sexPreference', 'MACHO', DEFAULT_ZONE_DENSITIES, 'METROPOLITANA');
    expect(updated.sexPreference).toBe('MACHO');
    expect(updated.minWeightStr).toBe('');
    expect(updated.maxWeightStr).toBe('');
  });
});

describe('orderCalculations: Consolidación de totales (summarizeOrderLines)', () => {
  it('debe sumar correctamente aves y jabas para pedidos multi-línea', () => {
    const lines: OrderLineDraft[] = [
      {
        id: '1',
        birdsStr: '300',
        cagesStr: '38',
        densityStr: '8',
        sexPreference: 'MACHO',
        minWeightStr: '',
        maxWeightStr: '',
        notes: 'Línea 1',
        lastEdited: 'birds',
      },
      {
        id: '2',
        birdsStr: '400',
        cagesStr: '40',
        densityStr: '10',
        sexPreference: 'HEMBRA',
        minWeightStr: '2.15',
        maxWeightStr: '2.35',
        notes: 'Línea 2',
        lastEdited: 'birds',
      },
    ];

    const summary = summarizeOrderLines(lines, DEFAULT_ZONE_DENSITIES, 'METROPOLITANA');
    expect(summary.totalBirds).toBe(700);
    expect(summary.totalCages).toBe(78); // 38 + 40 = 78
    expect(summary.lines.length).toBe(2);
  });
});

describe('orderCalculations: Formateo de fechas para visualización', () => {
  it('debe transformar formato YYYY-MM-DD a DD/MM/YYYY', () => {
    expect(formatDateDisplay('2026-11-19')).toBe('19/11/2026');
    expect(formatDateDisplay('2026-05-01')).toBe('01/05/2026');
  });

  it('debe retornar guión "-" cuando no se proporciona fecha', () => {
    expect(formatDateDisplay(null)).toBe('-');
    expect(formatDateDisplay(undefined)).toBe('-');
    expect(formatDateDisplay('')).toBe('-');
  });
});

describe('gpsRoutesData: Sanitización de Coordenadas Satelitales (Perú)', () => {
  it('debe aceptar coordenadas válidas en Perú (Latitud negativa ~ -0.1 a -18.5, Longitud ~ -68 a -81.5)', () => {
    // Lima / Lurín
    const coords = sanitizePeruCoordinates('-12.046374', '-77.042793');
    expect(coords).not.toBeNull();
    expect(coords?.lat).toBeCloseTo(-12.046374);
    expect(coords?.lng).toBeCloseTo(-77.042793);
  });

  it('debe detectar y corregir coordenadas invertidas (longitud puesta en campo latitud)', () => {
    const coords = sanitizePeruCoordinates('-77.042793', '-12.046374');
    expect(coords).not.toBeNull();
    expect(coords?.lat).toBeCloseTo(-12.046374);
    expect(coords?.lng).toBeCloseTo(-77.042793);
  });

  it('debe rechazar coordenadas fuera del territorio peruano', () => {
    // Madrid, España (Lat 40.4, Lng -3.7)
    const coords = sanitizePeruCoordinates('40.416775', '-3.703790');
    expect(coords).toBeNull();
  });
});
