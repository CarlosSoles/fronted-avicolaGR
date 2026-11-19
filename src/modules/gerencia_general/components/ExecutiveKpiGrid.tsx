// ==============================================================================
// COMPONENTE: GRID DE KPIS DIRECTIVOS (GERENCIA GENERAL)
// Archivo: fronted/src/modules/gerencia_general/components/ExecutiveKpiGrid.tsx
// ==============================================================================

import React from 'react';
import {
  TrendingUp,
  Package,
  Award,
  Bird,
  Layers,
  Scale,
  Truck,
  CheckCircle2,
} from 'lucide-react';
import { ExecutiveKPIs, LogisticsFleetAnalytics } from '../types/gerenciaGeneral';

interface Props {
  kpis: ExecutiveKPIs;
  logistics: LogisticsFleetAnalytics;
}

export const ExecutiveKpiGrid: React.FC<Props> = ({ kpis, logistics }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. Total Aves Vendidas */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Aves Comercializadas
          </span>
          <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-lg">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {kpis.total_birds_sold.toLocaleString()} <span className="text-sm font-medium text-slate-500 dark:text-slate-400">aves</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{kpis.total_tons_sold.toFixed(2)} TM estimadas</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{kpis.total_orders} pedidos</span>
          </div>
        </div>
      </div>

      {/* 2. Cumplimiento de Pedidos */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Cumplimiento OTIF
          </span>
          <div className="p-2.5 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded-lg">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {kpis.fulfillment_rate.toFixed(1)}%
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${
                kpis.fulfillment_rate >= 90
                  ? 'bg-emerald-500'
                  : kpis.fulfillment_rate >= 80
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, kpis.fulfillment_rate)}%` }}
            />
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Entregas a tiempo y sin quiebres
          </div>
        </div>
      </div>

      {/* 3. Stock en Pie en Granjas */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stock en Pie (Granjas)
          </span>
          <div className="p-2.5 bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 rounded-lg">
            <Bird className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {kpis.birds_in_stock.toLocaleString()} <span className="text-sm font-medium text-slate-500 dark:text-slate-400">vivas</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{kpis.active_barns} galpones en producción</span>
            <span className="font-semibold text-purple-600 dark:text-purple-400">
              {kpis.avg_weight_kg.toFixed(2)} kg prom.
            </span>
          </div>
        </div>
      </div>

      {/* 4. Eficiencia de Flota & Jaulas */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Operatividad de Flota
          </span>
          <div className="p-2.5 bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg">
            <Truck className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-3">
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {logistics.fleet_utilization_pct.toFixed(1)}% <span className="text-sm font-medium text-slate-500 dark:text-slate-400">uso</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{kpis.total_cages_dispatched.toLocaleString()} jaulas despachadas</span>
            <span className="font-semibold text-amber-600 dark:text-amber-400">
              {logistics.total_trips} viajes
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
