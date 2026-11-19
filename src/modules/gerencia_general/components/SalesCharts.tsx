// ==============================================================================
// COMPONENTE: REPORTES Y GRÁFICOS DE VENTAS & CLIENTES (GERENCIA GENERAL)
// Archivo: fronted/src/modules/gerencia_general/components/SalesCharts.tsx
// ==============================================================================

import React from 'react';
import { SalesAnalytics } from '../types/gerenciaGeneral';
import { Users, MapPin, PieChart, TrendingUp, Award } from 'lucide-react';

interface Props {
  sales: SalesAnalytics;
}

export const SalesCharts: React.FC<Props> = ({ sales }) => {
  const maxClientBirds = Math.max(...sales.top_clients.map((c) => c.total_birds), 1);
  const maxTrendBirds = Math.max(...sales.trend.map((t) => t.birds_sold), 1);

  return (
    <div className="space-y-6">
      {/* Fila 1: Top Clientes y Distribución Geográfica */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Clientes */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Top Clientes por Volumen
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {sales.top_clients.length} clientes principales
            </span>
          </div>

          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
            {sales.top_clients.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No hay ventas registradas en el período seleccionado.
              </p>
            ) : (
              sales.top_clients.map((client, idx) => {
                const pct = Math.round((client.total_birds / maxClientBirds) * 100);
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 truncate max-w-[240px]">
                        <span className="w-5 h-5 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          {idx + 1}
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {client.client_name}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {client.total_birds.toLocaleString()} aves
                        </span>
                        <span className="text-slate-400 ml-1.5 text-[11px]">
                          ({client.total_cages} jaulas · {client.orders_count} ped.)
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                      <div
                        className="bg-gradient-to-r from-emerald-500 to-teal-400 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Ventas por Zona y Sexo */}
        <div className="space-y-6">
          {/* Zonas de Distribución */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Distribución por Zona Geográfica
              </h3>
            </div>

            <div className="space-y-3">
              {sales.by_zone.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4">Sin datos de zonas.</p>
              ) : (
                sales.by_zone.map((zone, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {zone.zone_name} ({zone.zone_code})
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {zone.birds.toLocaleString()} aves ({zone.percentage.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                      <div
                        className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, zone.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Sexo del Ave */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <PieChart className="w-5 h-5 text-purple-500" />
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Proporción por Sexo (Macho / Hembra)
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {sales.by_sex.map((sexItem, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border ${
                    sexItem.sex === 'MACHO'
                      ? 'border-blue-200 bg-blue-50/50 dark:border-blue-900/50 dark:bg-blue-950/20'
                      : 'border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20'
                  }`}
                >
                  <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                    {sexItem.sex}
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {sexItem.percentage.toFixed(1)}%
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {sexItem.birds.toLocaleString()} aves ({sexItem.cages.toLocaleString()} jaulas)
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Fila 2: Tendencia de Ventas en el Tiempo */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Tendencia Cronológica de Despacho (Últimos Días)
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Aves despachadas por jornada
          </span>
        </div>

        {sales.trend.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            No hay registros temporales en el rango seleccionado.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="h-44 flex items-end gap-2 pt-4 px-2 border-b border-slate-200 dark:border-slate-700">
              {sales.trend.map((point, idx) => {
                const heightPct = Math.max(12, Math.round((point.birds_sold / maxTrendBirds) * 100));
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                    {/* Tooltip hover */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 bg-slate-900 text-white text-[10px] px-2 py-0.5 rounded shadow pointer-events-none whitespace-nowrap z-10">
                      {point.date}: {point.birds_sold.toLocaleString()} aves ({point.orders_count} ped.)
                    </div>
                    {/* Barra */}
                    <div
                      className="w-full max-w-[42px] bg-gradient-to-t from-emerald-600 to-teal-400 rounded-t-md transition-all duration-300 group-hover:brightness-110"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 truncate w-full text-center">
                      {point.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 px-2">
              <span>Progresión diaria de pedidos completados</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Pico máximo: {maxTrendBirds.toLocaleString()} aves/día
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
