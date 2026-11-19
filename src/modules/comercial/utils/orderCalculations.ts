// ==============================================================================
// UTILIDADES Y CÁLCULOS DE LÍNEAS DE PEDIDO COMERCIAL
// Archivo: fronted/src/modules/comercial/utils/orderCalculations.ts
// ==============================================================================

import {
  MIN_DENSITY,
  MIN_DENSITY_MACHO,
  MIN_DENSITY_HEMBRA,
  MAX_DENSITY,
  DEFAULT_DENSITY,
  getMinDensityForSex,
  ZoneCageDensity,
  resolveZoneDensity,
  computeCages,
  SexPreference,
} from '@/types/comercial';

export interface OrderLineDraft {
  id: string;
  birdsStr: string;
  cagesStr: string;
  densityStr: string;
  sexPreference: 'MACHO' | 'HEMBRA';
  minWeightStr: string;
  maxWeightStr: string;
  notes: string;
  lastEdited: 'birds' | 'cages';
}

/**
 * Crea una nueva línea de pedido con valores por defecto.
 * Regla de negocio:
 * - Variables de entrada modificables: Jabas y Densidad.
 * - Densidad mínima: 8 para Machos, 10 para Hembras.
 * - Cantidad de aves calculada: jabas * densidad.
 */
export const createOrderLine = (
  sex: 'MACHO' | 'HEMBRA' = 'MACHO',
  defaultDensity?: number
): OrderLineDraft => {
  const minDensity = getMinDensityForSex(sex);
  const rawDensity = defaultDensity ?? (sex === 'HEMBRA' ? 10 : 8);
  const density = Math.max(minDensity, Math.min(MAX_DENSITY, rawDensity));
  const defaultCages = sex === 'HEMBRA' ? 30 : 38;
  const birds = defaultCages * density;

  return {
    id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    birdsStr: String(birds),
    cagesStr: String(defaultCages),
    densityStr: String(density),
    sexPreference: sex,
    minWeightStr: sex === 'HEMBRA' ? '2.15' : '',
    maxWeightStr: sex === 'HEMBRA' ? '2.35' : '',
    notes: '',
    lastEdited: 'cages',
  };
};

/**
 * Formatea una fecha YYYY-MM-DD a DD/MM/YYYY.
 */
export const formatDateDisplay = (dateStr?: string | null): string => {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
};

/**
 * Calcula las jabas necesarias dado un número de aves y una densidad.
 */
export const calculateCagesFromBirds = (birds: number, density: number): number => {
  if (!Number.isFinite(birds) || birds <= 0) return 0;
  const d = Math.max(MIN_DENSITY, Math.min(MAX_DENSITY, density || DEFAULT_DENSITY));
  return Math.ceil(birds / d);
};

/**
 * Calcula las aves totales dado un número de jabas y una densidad.
 */
export const calculateBirdsFromCages = (cages: number, density: number): number => {
  if (!Number.isFinite(cages) || cages <= 0) return 0;
  const d = Math.max(MIN_DENSITY, Math.min(MAX_DENSITY, density || DEFAULT_DENSITY));
  return cages * d;
};

/**
 * Actualiza una línea de pedido.
 * El cálculo de aves es producto directo de: jabas * densidad.
 * La densidad mínima es 8 para MACHO y 10 para HEMBRA.
 */
export const updateOrderLineState = (
  line: OrderLineDraft,
  field: 'birdsStr' | 'cagesStr' | 'densityStr' | 'sexPreference' | 'minWeightStr' | 'maxWeightStr' | 'notes',
  value: string,
  zoneDensities: ZoneCageDensity[],
  zoneCode: string
): OrderLineDraft => {
  const next: OrderLineDraft = { ...line, [field]: value };

  if (field === 'sexPreference') {
    const newSex = value as 'MACHO' | 'HEMBRA';
    next.sexPreference = newSex;
    const minRequiredDensity = getMinDensityForSex(newSex);

    // Resolver densidad sugerida de zona para el nuevo sexo si la actual está por debajo del mínimo
    const zoneD = resolveZoneDensity(zoneDensities, zoneCode, newSex);
    let curD = parseInt(next.densityStr || '0', 10);
    if (!Number.isFinite(curD) || curD < minRequiredDensity) {
      curD = Math.max(minRequiredDensity, zoneD);
      next.densityStr = String(curD);
    } else if (curD > MAX_DENSITY) {
      curD = MAX_DENSITY;
      next.densityStr = String(MAX_DENSITY);
    }

    if (newSex === 'MACHO') {
      next.minWeightStr = '';
      next.maxWeightStr = '';
    } else if (newSex === 'HEMBRA' && !next.minWeightStr && !next.maxWeightStr) {
      next.minWeightStr = '2.15';
      next.maxWeightStr = '2.35';
    }

    const cages = parseInt(next.cagesStr || '', 10) || 0;
    next.birdsStr = cages > 0 ? String(cages * curD) : '0';
  } else if (field === 'cagesStr') {
    next.lastEdited = 'cages';
    next.cagesStr = value;
    const cages = parseInt(value, 10) || 0;
    const density = parseInt(next.densityStr || '', 10) || getMinDensityForSex(next.sexPreference);
    next.birdsStr = cages > 0 ? String(cages * density) : '0';
  } else if (field === 'densityStr') {
    next.densityStr = value;
    const density = parseInt(value, 10) || 0;
    const cages = parseInt(next.cagesStr || '', 10) || 0;
    next.birdsStr = cages > 0 && density > 0 ? String(cages * density) : '0';
  } else if (field === 'birdsStr') {
    // Si por compatibilidad se modifica aves directamente
    next.lastEdited = 'birds';
    next.birdsStr = value;
    const birds = parseInt(value, 10) || 0;
    const density = parseInt(next.densityStr || '', 10) || getMinDensityForSex(next.sexPreference);
    next.cagesStr = birds > 0 ? String(Math.ceil(birds / density)) : '';
  }

  return next;
};

export interface OrderLinesSummary {
  lines: Array<OrderLineDraft & { qty: number; density: number; cagesNeeded: number }>;
  totalBirds: number;
  totalCages: number;
}

/**
 * Consolida totales de aves y jaulas estimadas para un conjunto de líneas.
 */
export const summarizeOrderLines = (
  lines: OrderLineDraft[],
  zoneDensities: ZoneCageDensity[],
  zoneCode: string
): OrderLinesSummary => {
  let totalBirds = 0;
  let totalCages = 0;

  const summarizedLines = lines.map((line) => {
    const qty = parseInt(line.birdsStr, 10) || 0;
    const density =
      parseInt(line.densityStr, 10) ||
      resolveZoneDensity(zoneDensities, zoneCode, line.sexPreference);
    const cagesNeeded = parseInt(line.cagesStr, 10) || computeCages(qty, density);
    totalBirds += qty;
    totalCages += cagesNeeded;
    return { ...line, qty, density, cagesNeeded };
  });

  return {
    lines: summarizedLines,
    totalBirds,
    totalCages,
  };
};
