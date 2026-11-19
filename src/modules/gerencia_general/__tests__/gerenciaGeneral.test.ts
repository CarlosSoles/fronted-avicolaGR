// ==============================================================================
// PRUEBAS UNITARIAS: MÓDULO GERENCIA GENERAL
// Archivo: fronted/src/modules/gerencia_general/__tests__/gerenciaGeneral.test.ts
// ==============================================================================

import { describe, it, expect } from 'vitest';
import {
  ExecutiveKPIs,
  SalesAnalytics,
  StaffPerformanceAnalytics,
  ProductionStockAnalytics,
  LogisticsFleetAnalytics,
  ExecutiveFullReport,
} from '../types/gerenciaGeneral';

describe('Módulo de Gerencia General - Estructuras y Métricas Directivas', () => {
  it('debe validar la coherencia de los KPIs de cumplimiento y biomasa', () => {
    const kpis: ExecutiveKPIs = {
      total_birds_sold: 25400,
      total_tons_sold: 64.008,
      total_orders: 18,
      fulfillment_rate: 94.4,
      birds_in_stock: 120500,
      active_barns: 14,
      avg_weight_kg: 2.52,
      total_cages_dispatched: 3175,
    };

    expect(kpis.total_birds_sold).toBeGreaterThan(0);
    expect(kpis.fulfillment_rate).toBeLessThanOrEqual(100);
    expect(kpis.total_tons_sold).toBeCloseTo((kpis.total_birds_sold * kpis.avg_weight_kg) / 1000, 1);
  });

  it('debe calcular correctamente la suma de porcentajes por zona geográfica', () => {
    const sales: SalesAnalytics = {
      by_zone: [
        { zone_code: 'LIMA_METRO', zone_name: 'Lima Metropolitana', birds: 15000, cages: 1875, percentage: 60.0 },
        { zone_code: 'SUR_CHICO', zone_name: 'Sur Chico', birds: 6000, cages: 750, percentage: 24.0 },
        { zone_code: 'NORTE_CHICO', zone_name: 'Norte Chico', birds: 4000, cages: 500, percentage: 16.0 },
      ],
      by_sex: [
        { sex: 'MACHO', birds: 14000, cages: 1750, percentage: 56.0 },
        { sex: 'HEMBRA', birds: 11000, cages: 1375, percentage: 44.0 },
      ],
      top_clients: [
        { client_name: 'Distribuidora San Juan', zone_code: 'LIMA_METRO', orders_count: 5, total_birds: 8500, total_cages: 1063 },
      ],
      trend: [
        { date: '2026-11-18', birds_sold: 12000, cages_sold: 1500, orders_count: 8 },
        { date: '2026-11-19', birds_sold: 13000, cages_sold: 1625, orders_count: 10 },
      ],
    };

    const totalZonePct = sales.by_zone.reduce((acc, z) => acc + z.percentage, 0);
    expect(totalZonePct).toBeCloseTo(100.0, 1);

    const totalSexPct = sales.by_sex.reduce((acc, s) => acc + s.percentage, 0);
    expect(totalSexPct).toBeCloseTo(100.0, 1);
  });

  it('debe registrar y clasificar el desempeño del personal', () => {
    const staff: StaffPerformanceAnalytics = {
      sellers_ranking: [
        { seller_name: 'María Rodríguez', orders_count: 12, total_birds: 16000, total_cages: 2000, approved_pct: 95.0, rating: 'Excelente' },
        { seller_name: 'Juan Pérez', orders_count: 8, total_birds: 9400, total_cages: 1175, approved_pct: 88.0, rating: 'Muy Bueno' },
      ],
      drivers_performance: [
        { driver_name: 'Carlos Mendoza', plate: 'ABC-123', trips_count: 14, on_time_pct: 96.5, status: 'DISPONIBLE' },
      ],
      avg_times: {
        avg_farm_load_min: 35,
        avg_transit_min: 65,
        avg_total_cycle_min: 100,
      },
    };

    expect(staff.sellers_ranking[0].rating).toBe('Excelente');
    expect(staff.avg_times.avg_total_cycle_min).toBe(staff.avg_times.avg_farm_load_min + staff.avg_times.avg_transit_min);
  });
});
