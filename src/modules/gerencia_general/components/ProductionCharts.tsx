// ==============================================================================
// COMPONENTE: PRODUCCIÓN, GRANJAS & STOCK EN PIE (GERENCIA GENERAL)
// Archivo: fronted/src/modules/gerencia_general/components/ProductionCharts.tsx
// ==============================================================================

import React from 'react';
import { ProductionStockAnalytics } from '../types/gerenciaGeneral';
import { Bird, AlertTriangle, Scale, Warehouse } from 'lucide-react';

interface Props {
  production: ProductionStockAnalytics;
}

export const ProductionCharts: React.FC<Props> = ({ production }) => {
  const maxFarmBirds = Math.max(...production.by_farm.map((f) => f.total_birds), 1);

  return (
    <div className="space-y-6">
      {/* Tarjetas superiores de alerta y biomasa */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Galpones en Edad Crítica (≥ 45 días)
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {production.barns_ready_for_saca}{' '}
              <span className="text-sm font-normal text-slate-500">listos para saca inmediata</span>
            </div>
            <div className="text-xs text-rose-600 dark:text-rose-400 mt-0.5 font-medium">
              Prioridad 1 para evitar sobrecostos de conversión alimenticia
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 rounded-xl">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Biomasa Total en Pie Estimada
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {production.total_live_weight_tons.toFixed(2)}{' '}
              <span className="text-sm font-normal text-slate-500">Toneladas Métricas</span>
            </div>
            <div className="text-xs text-purple-600 dark:text-purple-400 mt-0.5 font-medium">
              Basado en muestreos biométricos ave por ave
            </div>
          </div>
        </div>
      </div>

      {/* Grilla principal: Existencias por Granja y Calibre de Pesos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Existencias por Granja */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Warehouse className="w-5 h-5 text-purple-500" />
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Existencias y Capacidad por Granja
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Disponible vs Reservado
            </span>
          </div>

          <div className="space-y-4">
            {production.by_farm.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No hay granjas registradas.</p>
            ) : (
              production.by_farm.map((farm, idx) => {
                const total = farm.total_birds || (farm.available_birds + farm.reserved_birds);
                const availPct = total > 0 ? Math.round((farm.available_birds / total) * 100) : 0;
                const reservPct = total > 0 ? 100 - availPct : 0;
                return (
                  <div key={idx} className="p-3.5 rounded-lg border border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {farm.farm_name}
                        </span>
                        <span className="ml-2 text-xs text-slate-500 font-medium">
                          ({farm.farm_code})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {farm.active_barns} galpones
                        </span>{' '}
                        · Edad prom.: {farm.avg_age_days.toFixed(1)} d
                      </div>
                    </div>

                    {/* Barra apilada disponible vs reservado */}
                    <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3 flex overflow-hidden">
                      <div
                        className="bg-emerald-500 h-3 transition-all duration-500"
                        style={{ width: `${availPct}%` }}
                        title={`Disponible: ${farm.available_birds.toLocaleString()} aves`}
                      />
                      <div
                        className="bg-amber-400 h-3 transition-all duration-500"
                        style={{ width: `${reservPct}%` }}
                        title={`Reservado: ${farm.reserved_birds.toLocaleString()} aves`}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                        Disponible: {farm.available_birds.toLocaleString()} aves
                      </span>
                      <span className="text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                        Reservado: {farm.reserved_birds.toLocaleString()} aves
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Distribución por Calibre de Pesos */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Distribución por Rango de Peso (Calibres)
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Curva biométrica
            </span>
          </div>

          <div className="space-y-4">
            {production.weight_distribution.map((dist, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {dist.range_label}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {dist.birds_count.toLocaleString()} aves ({dist.percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2.5">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${
                      idx === 0
                        ? 'bg-sky-400'
                        : idx === 1
                        ? 'bg-blue-500'
                        : idx === 2
                        ? 'bg-indigo-500'
                        : 'bg-purple-600'
                    }`}
                    style={{ width: `${Math.min(100, dist.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/50 dark:border-blue-900/40 rounded-lg text-xs text-slate-600 dark:text-slate-300">
            <strong>Criterio Comercial:</strong> El calibre intermedio (2.20 a 2.80 kg) concentra la
            mayoría de la demanda de pollerías y distribuidores mayoristas de Lima y Provincias.
          </div>
        </div>
      </div>
    </div>
  );
};
