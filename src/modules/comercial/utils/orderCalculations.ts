// ==============================================================================
// UTILIDADES Y CÁLCULOS DE LÍNEAS DE PEDIDO COMERCIAL
// Archivo: fronted/src/modules/comercial/utils/orderCalculations.ts
// ==============================================================================

import {
  MIN_DENSITY,
  MAX_DENSITY,
  DEFAULT_DENSITY,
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
 */
export const createOrderLine = (
  sex: 'MACHO' | 'HEMBRA' = 'MACHO',
  defaultDensity?: number
): OrderLineDraft => {
  const density = defaultDensity || DEFAULT_DENSITY;
  return {
    id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    birdsStr: '300',
    cagesStr: String(Math.ceil(300 / density)),
    densityStr: String(density),
    sexPreference: sex,
    minWeightStr: sex === 'HEMBRA' ? '2.15' : '',
    maxWeightStr: sex === 'HEMBRA' ? '2.35' : '',
    notes: '',
    lastEdited: 'birds',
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
 * Actualiza de forma bidireccional una línea de pedido según el campo modificado.
 */
export const updateOrderLineState = (
  line: OrderLineDraft,
  field: 'birdsStr' | 'cagesStr' | 'densityStr' | 'sexPreference' | 'minWeightStr' | 'maxWeightStr' | 'notes',
  value: string,
  zoneDensities: ZoneCageDensity[],
  zoneCode: string
): OrderLineDraft => {
  const next: OrderLineDraft = { ...line, [field]: value };
  const currentDensity =
    parseInt(field === 'densityStr' ? value : next.densityStr || '', 10) ||
    resolveZoneDensity(zoneDensities, zoneCode, next.sexPreference);
  const densityNum = Math.max(MIN_DENSITY, Math.min(MAX_DENSITY, currentDensity));

  if (field === 'birdsStr') {
    next.lastEdited = 'birds';
    next.birdsStr = value;
    const birds = parseInt(value, 10) || 0;
    next.cagesStr = birds > 0 ? String(Math.ceil(birds / densityNum)) : '';
  } else if (field === 'cagesStr') {
    next.lastEdited = 'cages';
    next.cagesStr = value;
    const cages = parseInt(value, 10) || 0;
    next.birdsStr = cages > 0 ? String(cages * densityNum) : '';
  } else if (field === 'densityStr') {
    next.densityStr = value;
    if (line.lastEdited === 'cages') {
      const cages = parseInt(next.cagesStr || '', 10) || 0;
      next.birdsStr = cages > 0 ? String(cages * densityNum) : '';
    } else {
      const birds = parseInt(next.birdsStr || '', 10) || 0;
      next.cagesStr = birds > 0 ? String(Math.ceil(birds / densityNum)) : '';
    }
  } else if (field === 'sexPreference') {
    next.sexPreference = value as 'MACHO' | 'HEMBRA';
    if (value === 'MACHO') {
      next.minWeightStr = '';
      next.maxWeightStr = '';
    } else if (value === 'HEMBRA' && !next.minWeightStr && !next.maxWeightStr) {
      next.minWeightStr = '2.15';
      next.maxWeightStr = '2.35';
    }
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
