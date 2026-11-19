// ==============================================================================
// SERVICIO DE CLIENTE API PARA GERENCIA GENERAL
// Archivo: fronted/src/modules/gerencia_general/services/gerenciaGeneralService.ts
// ==============================================================================

import { apiClient } from '@/lib/api';
import {
  ExecutiveFullReport,
  ExecutiveBriefResponse,
  ReportFilterParams,
} from '../types/gerenciaGeneral';

export const gerenciaGeneralService = {
  /**
   * Obtiene el reporte ejecutivo 360 consolidado con KPIs de ventas, personal,
   * producción y logística.
   */
  async getExecutiveReport(params?: ReportFilterParams): Promise<ExecutiveFullReport> {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('start_date', params.startDate);
    if (params?.endDate) query.append('end_date', params.endDate);
    if (params?.zoneCode) query.append('zone_code', params.zoneCode);
    if (params?.farmCode) query.append('farm_code', params.farmCode);

    const queryString = query.toString();
    const endpoint = `/gerencia-general/analytics${queryString ? `?${queryString}` : ''}`;
    return apiClient<ExecutiveFullReport>(endpoint);
  },

  /**
   * Obtiene el resumen estratégico y briefing de ROXI Copilot para Gerencia General.
   */
  async getExecutiveBrief(params?: {
    startDate?: string;
    endDate?: string;
    withAudio?: boolean;
  }): Promise<ExecutiveBriefResponse> {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('start_date', params.startDate);
    if (params?.endDate) query.append('end_date', params.endDate);
    if (params?.withAudio) query.append('with_audio', 'true');

    const queryString = query.toString();
    const endpoint = `/gerencia-general/brief${queryString ? `?${queryString}` : ''}`;
    return apiClient<ExecutiveBriefResponse>(endpoint);
  },
};
