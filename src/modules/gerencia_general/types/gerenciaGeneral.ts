// ==============================================================================
// TIPOS TYPESCRIPT DEL MÓDULO GERENCIA GENERAL
// Archivo: fronted/src/modules/gerencia_general/types/gerenciaGeneral.ts
// ==============================================================================

export interface ExecutiveKPIs {
  total_birds_sold: number;
  total_tons_sold: number;
  total_orders: number;
  fulfillment_rate: number;
  birds_in_stock: number;
  active_barns: number;
  avg_weight_kg: number;
  total_cages_dispatched: number;
}

export interface ZoneSalesItem {
  zone_code: string;
  zone_name: string;
  birds: number;
  cages: number;
  percentage: number;
}

export interface SexSalesItem {
  sex: string;
  birds: number;
  cages: number;
  percentage: number;
}

export interface TopClientItem {
  client_name: string;
  tax_id?: string | null;
  zone_code: string;
  orders_count: number;
  total_birds: number;
  total_cages: number;
}

export interface SalesTrendItem {
  date: string;
  birds_sold: number;
  cages_sold: number;
  orders_count: number;
}

export interface SalesAnalytics {
  by_zone: ZoneSalesItem[];
  by_sex: SexSalesItem[];
  top_clients: TopClientItem[];
  trend: SalesTrendItem[];
}

export interface SellerPerformanceItem {
  seller_name: string;
  orders_count: number;
  total_birds: number;
  total_cages: number;
  approved_pct: number;
  rating: string;
}

export interface DriverPerformanceItem {
  driver_name: string;
  plate: string;
  trips_count: number;
  on_time_pct: number;
  status: string;
}

export interface OperationTimesItem {
  avg_farm_load_min: number;
  avg_transit_min: number;
  avg_total_cycle_min: number;
}

export interface StaffPerformanceAnalytics {
  sellers_ranking: SellerPerformanceItem[];
  drivers_performance: DriverPerformanceItem[];
  avg_times: OperationTimesItem;
}

export interface FarmStockItem {
  farm_code: string;
  farm_name: string;
  total_birds: number;
  available_birds: number;
  reserved_birds: number;
  active_barns: number;
  avg_age_days: number;
}

export interface WeightDistributionItem {
  range_label: string;
  birds_count: number;
  percentage: number;
}

export interface ProductionStockAnalytics {
  by_farm: FarmStockItem[];
  weight_distribution: WeightDistributionItem[];
  barns_ready_for_saca: number;
  total_live_weight_tons: number;
}

export interface IncidentItem {
  reason: string;
  count: number;
  percentage: number;
}

export interface LogisticsFleetAnalytics {
  fleet_utilization_pct: number;
  total_trips: number;
  delivered_rate_pct: number;
  incident_reasons: IncidentItem[];
  avg_cages_per_truck: number;
}

export interface ExecutiveFullReport {
  generated_at: string;
  period_start: string;
  period_end: string;
  kpis: ExecutiveKPIs;
  sales: SalesAnalytics;
  staff: StaffPerformanceAnalytics;
  production: ProductionStockAnalytics;
  logistics: LogisticsFleetAnalytics;
}

export interface ExecutiveBriefResponse {
  headline: string;
  summary_points: string[];
  critical_alerts: string[];
  strategic_recommendations: string[];
  speech_text: string;
  audio_base64?: string | null;
}

export interface ReportFilterParams {
  startDate?: string;
  endDate?: string;
  zoneCode?: string;
  farmCode?: string;
}
