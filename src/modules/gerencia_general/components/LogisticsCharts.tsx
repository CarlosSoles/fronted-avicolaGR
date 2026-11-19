// ==============================================================================
// COMPONENTE: LOGÍSTICA & FLOTA (GERENCIA GENERAL)
// Archivo: fronted/src/modules/gerencia_general/components/LogisticsCharts.tsx
// ==============================================================================

import React from 'react';
import { LogisticsFleetAnalytics } from '../types/gerenciaGeneral';
import { Truck, CheckCircle2, AlertOctagon, Gauge, Box } from 'lucide-react';

interface Props {
  logistics: LogisticsFleetAnalytics;
}

export const LogisticsCharts: React.FC<Props> = ({ logistics }) => {
  return (
    <div className="space-y-6">
      {/* Indicadores Clave de Logística */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Utilización de Flota */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Utilización de Flota
            </span>
            <Gauge className="w-5 h-5 text-amber-500" />
          </div>
          <div className="text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {logistics.fleet_utilization_pct.toFixed(1)}%
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
            <div
              className="bg-amber-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, logistics.fleet_utilization_pct)}%` }}
            />
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {logistics.total_trips} viajes realizados en total
          </div>
        </div>

        {/* Tasa de Entrega Conforme */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Entregas Conformes (OTIF)
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {logistics.delivered_rate_pct.toFixed(1)}%
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
            <div
              className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, logistics.delivered_rate_pct)}%` }}
            />
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Cero mermas críticas en destino
          </div>
        </div>

        {/* Jaulas promedio por viaje */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Carga Promedio por Camión
            </span>
            <Box className="w-5 h-5 text-blue-500" />
          </div>
          <div className="text-3xl font-bold text-slate-900 dark:text-white mt-2">
            {logistics.avg_cages_per_truck}{' '}
            <span className="text-base font-normal text-slate-500">jaulas</span>
          </div>
          <div className="text-xs text-slate-500 mt-3">
            Aprox. {(logistics.avg_cages_per_truck * 8).toLocaleString()} pollos por viaje típico
          </div>
        </div>
      </div>

      {/* Incidencias de Transporte */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-5 h-5 text-rose-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Causas de Retraso o Incidencias de Transporte
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Control de Calidad en Ruta
          </span>
        </div>

        <div className="space-y-3">
          {logistics.incident_reasons.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              No se registraron incidencias en este período.
            </p>
          ) : (
            logistics.incident_reasons.map((inc, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {inc.reason}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {inc.count} incidentes ({inc.percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                  <div
                    className="bg-rose-500 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, inc.percentage)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
