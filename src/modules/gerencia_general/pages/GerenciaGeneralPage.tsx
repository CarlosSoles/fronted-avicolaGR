// ==============================================================================
// PÁGINA PRINCIPAL: GERENCIA GENERAL (TABLERO DIRECTIVO & REPORTES)
// Archivo: fronted/src/modules/gerencia_general/pages/GerenciaGeneralPage.tsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  TrendingUp,
  Users,
  Bird,
  Truck,
  Bot,
  RefreshCw,
  Download,
  Calendar,
  Layers,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { ExecutiveFullReport } from '../types/gerenciaGeneral';
import { gerenciaGeneralService } from '../services/gerenciaGeneralService';
import { ExecutiveKpiGrid } from '../components/ExecutiveKpiGrid';
import { SalesCharts } from '../components/SalesCharts';
import { StaffCharts } from '../components/StaffCharts';
import { ProductionCharts } from '../components/ProductionCharts';
import { LogisticsCharts } from '../components/LogisticsCharts';
import { RoxiExecutiveBrief } from '../components/RoxiExecutiveBrief';

type ActiveTab = 'overview' | 'sales' | 'staff' | 'production' | 'logistics' | 'roxi';

export const GerenciaGeneralPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [report, setReport] = useState<ExecutiveFullReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros de fecha
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState<string>(() => {
    return new Date().toISOString().slice(0, 10);
  });

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await gerenciaGeneralService.getExecutiveReport({
        startDate,
        endDate,
      });
      setReport(data);
    } catch (err: any) {
      console.error('Error al sincronizar datos directivos desde la base de datos:', err);
      setError(
        err.message || 'No se pudo conectar con el servidor backend. Verifique que el servicio esté activo para consultar la base de datos.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [startDate, endDate]);

  const handleExportCSV = () => {
    if (!report) return;
    const rows = [
      ['Reporte Ejecutivo Avícola GR', `Generado: ${report.generated_at}`],
      ['Período', `${report.period_start} a ${report.period_end}`],
      [],
      ['KPIs Directivos', 'Valor'],
      ['Total Aves Vendidas', report.kpis.total_birds_sold],
      ['Total Toneladas Vendidas (TM)', report.kpis.total_tons_sold],
      ['Total Pedidos', report.kpis.total_orders],
      ['Tasa Cumplimiento (%)', report.kpis.fulfillment_rate],
      ['Aves en Stock Granja', report.kpis.birds_in_stock],
      ['Galpones Activos', report.kpis.active_barns],
      ['Peso Promedio en Pie (kg)', report.kpis.avg_weight_kg],
      ['Total Jaulas Despachadas', report.kpis.total_cages_dispatched],
      [],
      ['Ranking Vendedores', 'Pedidos', 'Aves', 'Jaulas', 'Aprobación %', 'Calificación'],
      ...report.staff.sellers_ranking.map((s) => [
        s.seller_name,
        s.orders_count,
        s.total_birds,
        s.total_cages,
        s.approved_pct,
        s.rating,
      ]),
      [],
      ['Top Clientes', 'Zona', 'Pedidos', 'Total Aves', 'Total Jaulas'],
      ...report.sales.top_clients.map((c) => [
        c.client_name,
        c.zone_code,
        c.orders_count,
        c.total_birds,
        c.total_cages,
      ]),
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      rows.map((e) => e.map((val) => `"${val}"`).join(',')).join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `reporte_gerencia_general_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const setPresetDate = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  };

  const tabs: { id: ActiveTab; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Tablero 360°', icon: Layers },
    { id: 'sales', label: 'Ventas & Clientes', icon: TrendingUp },
    { id: 'staff', label: 'Personal & Productividad', icon: Users },
    { id: 'production', label: 'Producción & Granjas', icon: Bird },
    { id: 'logistics', label: 'Logística & Flota', icon: Truck },
    { id: 'roxi', label: 'ROXI Copilot', icon: Bot },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Cabecera Principal de Gerencia */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-lg">
                <BarChart3 className="w-6 h-6" />
              </span>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Módulo de Gerencia General
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Panel directivo consolidado de analítica, ventas, personal, existencias y flota
                </p>
              </div>
            </div>
          </div>

          {/* Filtros de Fecha & Acciones */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700/60 p-1 rounded-xl text-xs">
              <button
                onClick={() => setPresetDate(1)}
                className="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
              >
                Hoy
              </button>
              <button
                onClick={() => setPresetDate(7)}
                className="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
              >
                7 días
              </button>
              <button
                onClick={() => setPresetDate(30)}
                className="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
              >
                30 días
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-3 py-1.5 rounded-xl text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent border-0 p-0 text-slate-800 dark:text-slate-200 focus:ring-0 text-xs cursor-pointer"
              />
              <span className="text-slate-400">a</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent border-0 p-0 text-slate-800 dark:text-slate-200 focus:ring-0 text-xs cursor-pointer"
              />
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
              title="Actualizar datos"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={handleExportCSV}
              disabled={!report}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </button>
          </div>
        </div>

        {/* Barra de Pestañas de Navegación Directiva */}
        <div className="flex items-center gap-1 mt-6 border-b border-slate-200 dark:border-slate-700 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all ${
                  isActive
                    ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Estados de Carga y Error */}
      {loading && !report && (
        <div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 text-slate-500">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Consolidando información estratégica...</span>
        </div>
      )}

      {error && !report && (
        <div className="p-6 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-200">
          <div className="font-bold text-base">Error al cargar datos directivos</div>
          <p className="text-sm mt-1">{error}</p>
          <button
            onClick={loadData}
            className="mt-3 px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Contenido según la pestaña activa */}
      {report && (
        <div className="space-y-6">
          {/* 1. TABLERO 360 */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Grid de 4 KPIs ejecutivos principales */}
              <ExecutiveKpiGrid kpis={report.kpis} logistics={report.logistics} />

              {/* Resumen de Gráficos de Ventas */}
              <SalesCharts sales={report.sales} />
            </div>
          )}

          {/* 2. VENTAS & CLIENTES */}
          {activeTab === 'sales' && <SalesCharts sales={report.sales} />}

          {/* 3. PERSONAL & PRODUCTIVIDAD */}
          {activeTab === 'staff' && <StaffCharts staff={report.staff} />}

          {/* 4. PRODUCCIÓN & GRANJAS */}
          {activeTab === 'production' && <ProductionCharts production={report.production} />}

          {/* 5. LOGÍSTICA & FLOTA */}
          {activeTab === 'logistics' && <LogisticsCharts logistics={report.logistics} />}

          {/* 6. ROXI COPILOT EJECUTIVO */}
          {activeTab === 'roxi' && (
            <div className="space-y-6">
              <RoxiExecutiveBrief startDate={startDate} endDate={endDate} />
              <div className="p-5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <h3 className="font-bold text-slate-900 dark:text-white text-base mb-2">
                  Capacidades del Asistente Ejecutivo ROXI
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  ROXI analiza en tiempo real el saldo de galpones de Pecuaria, los pedidos comerciales registrados, el historial de despachos y los tiempos de tránsito. Como Gerente General, puedes consultar proyecciones, detectar cuellos de botella antes de que afecten la rentabilidad y escuchar el resumen operativo narrado por voz para toma ágil de decisiones.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
