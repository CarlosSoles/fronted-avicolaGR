// ==============================================================================
// COMPONENTE: DESEMPEÑO DEL PERSONAL & PRODUCTIVIDAD (GERENCIA GENERAL)
// Archivo: fronted/src/modules/gerencia_general/components/StaffCharts.tsx
// ==============================================================================

import React from 'react';
import { StaffPerformanceAnalytics } from '../types/gerenciaGeneral';
import { Users, Truck, Clock, Star, CheckCircle, ShieldAlert } from 'lucide-react';

interface Props {
  staff: StaffPerformanceAnalytics;
}

export const StaffCharts: React.FC<Props> = ({ staff }) => {
  return (
    <div className="space-y-6">
      {/* 1. Métricas de Tiempo de Operación */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase">
            <Clock className="w-4 h-4 text-blue-500" />
            Carga en Granja
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {staff.avg_times.avg_farm_load_min} <span className="text-sm font-normal text-slate-500">minutos</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Desde arribo de camión hasta pesaje final
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase">
            <Truck className="w-4 h-4 text-purple-500" />
            Tránsito en Ruta
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {staff.avg_times.avg_transit_min} <span className="text-sm font-normal text-slate-500">minutos</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Trayecto promedio granja a destino de cliente
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            Ciclo Total de Saca
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {staff.avg_times.avg_total_cycle_min} <span className="text-sm font-normal text-slate-500">minutos</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {(staff.avg_times.avg_total_cycle_min / 60).toFixed(1)} horas de ciclo promedio
          </div>
        </div>
      </div>

      {/* 2. Ranking de Vendedores */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Desempeño del Equipo Comercial (Ranking de Vendedores)
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Tasa de aprobación y volumen colocado
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Vendedor</th>
                <th className="px-4 py-3 font-semibold text-right">Pedidos Atendidos</th>
                <th className="px-4 py-3 font-semibold text-right">Aves Colocadas</th>
                <th className="px-4 py-3 font-semibold text-right">Jaulas</th>
                <th className="px-4 py-3 font-semibold text-right">Aprobación (%)</th>
                <th className="px-4 py-3 font-semibold text-center">Calificación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {staff.sellers_ranking.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-6 text-slate-400 text-sm">
                    No hay registro de vendedores en el período.
                  </td>
                </tr>
              ) : (
                staff.sellers_ranking.map((seller, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/30">
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      {seller.seller_name}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300 font-semibold">
                      {seller.orders_count}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                      {seller.total_birds.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-400">
                      {seller.total_cages.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {seller.approved_pct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          seller.rating === 'Excelente'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : seller.rating === 'Muy Bueno'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <Star className="w-3 h-3 fill-current" />
                        {seller.rating}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Rendimiento de Conductores */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-amber-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Eficiencia de Conductores & Entregas
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Índice de puntualidad en ruta
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {staff.drivers_performance.map((driver, idx) => (
            <div
              key={idx}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">
                  {driver.driver_name}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                  {driver.plate}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs pt-1">
                <span className="text-slate-500">Puntualidad:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  {driver.on_time_pct.toFixed(1)}%
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5">
                <div
                  className="bg-emerald-500 h-1.5 rounded-full"
                  style={{ width: `${driver.on_time_pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <span>{driver.trips_count} viajes completados</span>
                <span className="text-blue-600 dark:text-blue-400 font-medium">{driver.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
