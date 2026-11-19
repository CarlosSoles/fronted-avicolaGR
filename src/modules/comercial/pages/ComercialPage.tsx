// ==============================================================================
// PÁGINA CENTRAL DEL MÓDULO COMERCIAL Y PROGRAMACIÓN
// Archivo: fronted/src/modules/comercial/pages/ComercialPage.tsx
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/modules/auth/context/AuthContext';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ModuleTabs, ModuleTabItem } from '@/components/ui/ModuleTabs';
import { OrderDateFilter } from '@/components/ui/OrderDateFilter';
import { KpiCard } from '@/components/ui/KpiCard';
import { LazyFlotaGpsMap as FlotaGpsMap } from '@/modules/gerencia/components/gps/LazyFlotaGpsMap';
import { gpsSimulationStore } from '@/modules/gerencia/components/gps/gpsSimulationStore';
import { sanitizePeruCoordinates } from '@/modules/gerencia/components/gps/gpsRoutesData';
import {
  DateFilterValue,
  DEFAULT_DATE_FILTER,
  resolveRange,
  orderDateKey,
  matchesRange,
} from '@/lib/dateFilters';
import {
  Client,
  ClientCreatePayload,
  ClientUpdatePayload,
  SalesOrder,
  OrderCreatePayload,
  OrderActionPayload,
  SexPreference,
  ProgramacionTransporteItem,
  ProgramacionTransporteResponse,
  computeCages,
  clampDensity,
  MIN_DENSITY,
  MAX_DENSITY,
  DEFAULT_DENSITY,
  ZoneCageDensity,
  DEFAULT_ZONE_DENSITIES,
  resolveZoneDensity,
  ESTADO_COMERCIAL_META,
  deriveEstadoComercial,
} from '@/types/comercial';
import { TablaGeneralSaldoItem, OFFICIAL_FARMS } from '@/types/pecuaria';
import {
  ShoppingCart,
  Calendar,
  PlusCircle,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Filter,
  Building2,
  User,
  UserPlus,
  ArrowRight,
  ShieldCheck,
  CheckCircle,
  RotateCcw,
  Eye,
  Info,
  Layers,
  Sparkles,
  Truck,
  Package,
  Download,
  FileText,
  MapPin,
  ExternalLink,
  Pencil,
  Trash2,
} from 'lucide-react';
import { NewOrderModal } from '../components/NewOrderModal';
import { NewClientModal } from '../components/NewClientModal';
import { EditClientModal } from '../components/EditClientModal';
import { TrackingRouteModal } from '../components/TrackingRouteModal';
import { formatDateDisplay } from '../utils/orderCalculations';

export { formatDateDisplay };

export const ComercialPage: React.FC = () => {
  const { user } = useAuth();

  // Solo vendedores y administradores capturan pedidos; el gestor usa esta vista para clientes
  const canCreateOrders = user?.role === 'vendedor' || user?.role === 'admin_sistema';

  // Estados de navegación interna por pestañas
  const [activeTab, setActiveTab] = useState<'programacion' | 'clientes' | 'monitoreo'>('programacion');
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState<boolean>(false);
  const [orderNotes, setOrderNotes] = useState<string>('');

  // Datos principales: la base de datos es la única fuente de verdad
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [pecuariaItems, setPecuariaItems] = useState<TablaGeneralSaldoItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Filtros de la pestaña Programación
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(DEFAULT_DATE_FILTER);
  const dateRange = useMemo(() => resolveRange(dateFilter), [dateFilter]);

  // Mantiene el simulador de flota sincronizado con la cartera visible del vendedor
  useEffect(() => {
    gpsSimulationStore.syncOrders(orders);
  }, [orders]);

  const [zoneDensities, setZoneDensities] = useState<ZoneCageDensity[]>(DEFAULT_ZONE_DENSITIES);
  const [newlyCreatedClient, setNewlyCreatedClient] = useState<Client | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Modales de Acción del Gestor Comercial (Dar OK / Observar / Cancelar / Detalle)
  const [selectedOrderForAction, setSelectedOrderForAction] = useState<SalesOrder | null>(null);
  const [okModalOpen, setOkModalOpen] = useState<boolean>(false);
  const [observarModalOpen, setObservarModalOpen] = useState<boolean>(false);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [trackingOrder, setTrackingOrder] = useState<SalesOrder | null>(null);

  // Modales de Clientes
  const [newClientModalOpen, setNewClientModalOpen] = useState<boolean>(false);
  const [editClientModalOpen, setEditClientModalOpen] = useState<boolean>(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  // Pestaña "Clientes": listado y búsqueda
  const [clientSearchQuery, setClientSearchQuery] = useState<string>('');
  const [clientZoneFilter, setClientZoneFilter] = useState<string>('ALL');

  // Campos para la acción de Dar OK
  const [okFarmCode, setOkFarmCode] = useState<string>('');
  const [okBarnCode, setOkBarnCode] = useState<string>('');
  const [okAllocatedQtyStr, setOkAllocatedQtyStr] = useState<string>('');
  const [okDensityStr, setOkDensityStr] = useState<string>(String(DEFAULT_DENSITY));
  const [okObservation, setOkObservation] = useState<string>('');

  // Campos para la observación
  const [observationText, setObservationText] = useState<string>('');

  // Roles y permisos
  const isGestorOrAdmin = useMemo(() => {
    return user?.role === 'gestor_comercial' || user?.role === 'gerente_comercial' || user?.role === 'admin_sistema';
  }, [user]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Carga inicial de datos desde Backend en paralelo
  const loadInitialData = async () => {
    setIsLoading(true);
    try {
      const [ordersRes, clientsRes, pecuariaRes, densitiesRes] = await Promise.allSettled([
        apiClient<SalesOrder[]>('/comercial/orders'),
        apiClient<Client[]>('/comercial/clients'),
        apiClient<any>('/pecuaria/tabla-general-saldo'),
        apiClient<ZoneCageDensity[]>('/admin/zone-densities'),
      ]);

      // 1. Pedidos
      if (ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value)) {
        setOrders(ordersRes.value);
        localStorage.setItem('avicola_comercial_orders', JSON.stringify(ordersRes.value));
      } else {
        const local = localStorage.getItem('avicola_comercial_orders');
        if (local) {
          try {
            setOrders(JSON.parse(local));
          } catch {}
        }
      }

      // 2. Clientes
      if (clientsRes.status === 'fulfilled' && Array.isArray(clientsRes.value)) {
        const clientsData = clientsRes.value;
        setClients((prev) => {
          const map = new Map<string, Client>();
          clientsData.forEach((c) => map.set(c.id, c));
          prev.forEach((c) => {
            if (!map.has(c.id)) map.set(c.id, c);
          });
          const combined = Array.from(map.values());
          localStorage.setItem('avicola_comercial_clients', JSON.stringify(combined));
          return combined;
        });
      } else {
        const localClients = localStorage.getItem('avicola_comercial_clients');
        if (localClients) {
          try {
            setClients(JSON.parse(localClients));
          } catch {}
        }
      }

      // 3. Disponibilidad de Pecuaria
      if (pecuariaRes.status === 'fulfilled') {
        const rawList = pecuariaRes.value?.data || pecuariaRes.value?.items;
        if (rawList && Array.isArray(rawList) && rawList.length > 0) {
          const sanitized = rawList
            .filter((d: any) => (d.sex === 'MACHO' || d.sex === 'HEMBRA' || d.sex === 'MIXTO') && !d.is_closed)
            .map((d: any) => ({
              ...d,
              farm_code: d.farm_code || d.farm_name?.substring(0, 5).toUpperCase(),
            }));
          setPecuariaItems(sanitized);
          localStorage.setItem('avicola_pecuaria_table_items', JSON.stringify(sanitized));
        } else {
          // Sin lotes en la base: no se inventan galpones
          setPecuariaItems([]);
        }
      }

      // 4. Densidades por Zona configuradas desde Administración
      if (densitiesRes.status === 'fulfilled' && Array.isArray(densitiesRes.value) && densitiesRes.value.length > 0) {
        setZoneDensities(densitiesRes.value);
        localStorage.setItem('avicola_zone_densities', JSON.stringify(densitiesRes.value));
      } else {
        const localDensities = localStorage.getItem('avicola_zone_densities');
        if (localDensities) {
          try {
            setZoneDensities(JSON.parse(localDensities));
          } catch {}
        }
      }
    } catch (err: any) {
      console.warn('Error al cargar datos comerciales:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // ---------------------------------------------------------------------------
  // DISPONIBILIDAD EN VIVO (el saldo lo administra el backend, no el navegador)
  // ---------------------------------------------------------------------------
  // Disponibilidad en vivo del galpón seleccionado en el modal Dar OK del Gestor
  const okBarnAvailability = useMemo(() => {
    return pecuariaItems.find(
      (item) => item.farm_code === okFarmCode && item.barn_code === okBarnCode
    );
  }, [pecuariaItems, okFarmCode, okBarnCode]);

  // Abrir modal de nuevo cliente (+ Nuevo Cliente)
  const handleOpenNewClientModal = () => {
    setNewClientModalOpen(true);
  };

  // Abrir modal de Aprobación
  const handleOpenOkModal = (order: SalesOrder) => {
    setSelectedOrderForAction(order);
    setOkFarmCode(order.assigned_farm_code || order.suggested_farm_code || 'TRAD1');
    setOkBarnCode(order.assigned_barn_code || order.suggested_barn_code || 'G-01');
    setOkAllocatedQtyStr(String(order.requested_quantity));
    setOkDensityStr(
      String(
        order.density_birds_per_cage ||
          resolveZoneDensity(zoneDensities, order.zone_code, order.sex_preference || 'MACHO')
      )
    );
    setOkObservation(`Aprobación formal verificada por Gestor Comercial (${user?.username || 'gestor'}). Stock apto para saca programada.`);
    setOkModalOpen(true);
  };

  // Ejecutar Aprobación por el Gestor Comercial
  const handleConfirmDarOk = async () => {
    if (!selectedOrderForAction) return;
    const qty = parseInt(okAllocatedQtyStr, 10) || 0;

    if (qty <= 0) {
      alert('La cantidad a reservar debe ser mayor a 0 aves.');
      return;
    }

    const densityNum = parseInt(okDensityStr, 10);
    if (!Number.isFinite(densityNum) || densityNum < MIN_DENSITY || densityNum > MAX_DENSITY) {
      alert(`La densidad debe estar entre ${MIN_DENSITY} y ${MAX_DENSITY} aves por jaula.`);
      return;
    }

    if (okBarnAvailability && qty > okBarnAvailability.barn_balance_available) {
      alert(
        `Saldo insuficiente en ${okFarmCode} ${okBarnCode}: ` +
        `${okBarnAvailability.barn_balance_available.toLocaleString()} disponibles vs ${qty.toLocaleString()} solicitadas. ` +
        'Ajusta la cantidad o selecciona otro galpón.'
      );
      return;
    }

    setIsSubmitting(true);
    const payload: OrderActionPayload = {
      farm_code: okFarmCode,
      barn_code: okBarnCode,
      allocated_quantity: qty,
      density_birds_per_cage: densityNum,
      observation: okObservation.trim() || undefined,
    };

    try {
      // El backend valida y descuenta el saldo; sin respaldo local
      const updatedOrder = await apiClient<SalesOrder>(`/comercial/orders/${selectedOrderForAction.id}/dar-ok`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      // El saldo lo descuenta el backend; refrescamos la disponibilidad real
      loadInitialData();

      const updatedList = orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
      setOrders(updatedList);
      localStorage.setItem('avicola_comercial_orders', JSON.stringify(updatedList));

      setOkModalOpen(false);
      showToast(`✔ Pedido [${selectedOrderForAction.order_number}] APROBADO formalmente. Se reservaron ${qty.toLocaleString()} aves de [${okFarmCode} - ${okBarnCode}].`);
    } catch (err: any) {
      alert(err.message || 'Error al aprobar el pedido.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cierre formal de galpón por el Gestor Comercial (Fin de saca / liquidación)
  const handleCloseBarn = async (barnId: string, farmCode: string, barnCode: string) => {
    if (!confirm(`¿Estás seguro de cerrar formalmente el galpón [${farmCode} - ${barnCode}] por fin de saca? Se notificará al módulo de Pecuaria.`)) {
      return;
    }
    try {
      await apiClient(`/pecuaria/barns/${barnId}/close`, { method: 'PATCH' });
      showToast(`✔ Galpón [${farmCode} - ${barnCode}] cerrado. Se notificó a Pecuaria.`);
      setOkModalOpen(false);
      loadInitialData();
    } catch (err: any) {
      alert(err.message || 'Error al cerrar el galpón.');
    }
  };

  // Abrir modal de observación
  const handleOpenObservarModal = (order: SalesOrder) => {
    setSelectedOrderForAction(order);
    setObservationText(order.gestor_observation || '');
    setObservarModalOpen(true);
  };

  // Confirmar observación
  const handleConfirmObservar = async () => {
    if (!selectedOrderForAction || !observationText.trim()) return;
    setIsSubmitting(true);

    try {
      let updatedOrder: SalesOrder;
      try {
        updatedOrder = await apiClient<SalesOrder>(`/comercial/orders/${selectedOrderForAction.id}/observar`, {
          method: 'POST',
          body: JSON.stringify({ observation: observationText.trim() }),
        });
      } catch {
        updatedOrder = {
          ...selectedOrderForAction,
          status: 'CON_OBSERVACION',
          gestor_username: user?.username || 'gestor_comercial',
          gestor_observation: observationText.trim(),
          updated_at: new Date().toISOString(),
        };
      }

      const updatedList = orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
      setOrders(updatedList);
      localStorage.setItem('avicola_comercial_orders', JSON.stringify(updatedList));

      setObservarModalOpen(false);
      showToast(`⚠ Pedido [${selectedOrderForAction.order_number}] devuelto con observación al vendedor.`);
    } catch (err: any) {
      alert(err.message || 'Error al enviar observación.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cancelar pedido
  const handleCancelOrder = async (order: SalesOrder) => {
    if (!window.confirm(`¿Está seguro de cancelar el pedido [${order.order_number}]?`)) return;

    try {
      let updatedOrder: SalesOrder;
      try {
        updatedOrder = await apiClient<SalesOrder>(`/comercial/orders/${order.id}/cancelar`, {
          method: 'POST',
          body: JSON.stringify({ observation: 'Cancelado por usuario' }),
        });
      } catch {
        updatedOrder = {
          ...order,
          status: 'CANCELADO',
          updated_at: new Date().toISOString(),
        };
      }

      // El backend libera la reserva al cancelar; refrescamos la disponibilidad real
      if (order.status === 'APROBADO_RESERVADO') {
        loadInitialData();
        showToast(`Pedido [${order.order_number}] cancelado. Se liberó la reserva en el galpón.`);
      } else {
        showToast(`Pedido [${order.order_number}] cancelado.`);
      }

      const updatedList = orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
      setOrders(updatedList);
      localStorage.setItem('avicola_comercial_orders', JSON.stringify(updatedList));
    } catch (err: any) {
      alert(err.message || 'Error al cancelar pedido.');
    }
  };

  // Abrir modal de edición de cliente
  const handleOpenEditClient = (client: Client) => {
    setEditingClient(client);
    setEditClientModalOpen(true);
  };

  // Pedidos con transporte asignado: base de la pestaña "Mis Transportes"
  const transportOrders = useMemo(
    () => orders.filter((o) => o.transport_assigned && o.status !== 'CANCELADO'),
    [orders]
  );

  // Filtrado de clientes para la pestaña Clientes
  const filteredClients = useMemo(() => {
    const q = clientSearchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (clientZoneFilter !== 'ALL' && c.zone_code !== clientZoneFilter) return false;
      if (!q) return true;
      return (
        c.business_name.toLowerCase().includes(q) ||
        c.tax_id.toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.contact_phone || '').toLowerCase().includes(q)
      );
    });
  }, [clients, clientSearchQuery, clientZoneFilter]);

  const ESTADOS_COMERCIALES = ESTADO_COMERCIAL_META;

  // Filtrado de pedidos para la pestaña Programación
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && statusFilter !== 'CON_OBSERVACION') {
        // Filtro por estado comercial (excepto CON_OBSERVACION que se maneja especial)
        const eco = deriveEstadoComercial(o);
        if (eco !== statusFilter) return false;
      }
      // Filtro especial: "Con observación" es un estado transversal visible
      if (statusFilter === 'CON_OBSERVACION' && o.status !== 'CON_OBSERVACION') return false;
      if (zoneFilter !== 'ALL' && o.zone_code !== zoneFilter) return false;
      // Filtro por fecha (saca o registro) según el criterio elegido
      if (!matchesRange(orderDateKey(o, dateFilter.criterion), dateRange)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchNum = o.order_number.toLowerCase().includes(q);
        const matchClient = o.client_name.toLowerCase().includes(q);
        const matchRef = o.external_reference?.toLowerCase().includes(q) || false;
        const matchFarm = o.assigned_farm_code?.toLowerCase().includes(q) || o.suggested_farm_code?.toLowerCase().includes(q) || false;
        if (!matchNum && !matchClient && !matchRef && !matchFarm) return false;
      }
      return true;
    });
  }, [orders, statusFilter, zoneFilter, searchQuery, dateFilter.criterion, dateRange]);

  // KPIs de la pestaña Programación
  const kpiTotal = orders.length;
  const kpiPreprogramacion = orders.filter((o) => deriveEstadoComercial(o) === 'PREPROGRAMACION').length;
  const kpiProgramados = orders.filter((o) => deriveEstadoComercial(o) === 'PROGRAMADO' || deriveEstadoComercial(o) === 'PROGRAMADO_CON_CAMION').length;
  const kpiObservados = orders.filter((o) => o.status === 'CON_OBSERVACION').length;
  const kpiTotalAves = orders
    .filter((o) => o.status !== 'CANCELADO')
    .reduce((acc, curr) => acc + curr.requested_quantity, 0);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 p-4 bg-slate-900 text-white rounded-xl shadow-2xl flex items-center gap-3 animate-fade-in border border-slate-700">
          <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header Corporativo del Área Comercial */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-black text-slate-950 dark:text-slate-50 tracking-tight flex items-center gap-2.5">
          <ShoppingCart className="w-7 h-7 text-red-600" />
          <span>Área Comercial</span>
        </h1>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadInitialData}
            isLoading={isLoading}
            className="border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold"
            title="Refrescar información"
          >
            <RotateCcw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Selector de Pestañas Principales */}
      <ModuleTabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={([
          {
            id: 'programacion',
            label: 'Programación de Pedidos',
            icon: <Calendar className="w-4 h-4 shrink-0" />,
            badge: (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {orders.length}
              </span>
            ),
          },
          {
            id: 'clientes',
            label: 'Clientes',
            icon: <Building2 className="w-4 h-4 shrink-0" />,
            badge: (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {clients.length}
              </span>
            ),
          },
          {
            id: 'monitoreo',
            label: 'Mis Transportes',
            icon: <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />,
            badge: (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {transportOrders.length}
              </span>
            ),
          },
        ] as ModuleTabItem<'programacion' | 'clientes' | 'monitoreo'>[])}
      />

      {/* ========================================================================= */}
      {/* PESTAÑA 1: APARTADO DE "PROGRAMACIÓN" (REVISIÓN DE ESTADO Y DAR OK GESTOR) */}
      {/* ========================================================================= */}
      {activeTab === 'programacion' && (
        <div className="space-y-5">
          {/* Tarjetas de KPIs de la Programación Comercial */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <KpiCard
              title="Total pedidos"
              value={kpiTotal}
              subtitle="Cartera comercial activa"
              accent="slate"
            />
            <KpiCard
              title="Preprogramación"
              value={kpiPreprogramacion}
              subtitle="Esperando asignación del gestor"
              accent="amber"
            />
            <KpiCard
              title="Programados"
              value={kpiProgramados}
              subtitle="Con reserva en firme para saca"
              accent="sky"
            />
            <KpiCard
              title="Con observación"
              value={kpiObservados}
              subtitle="Requieren ajuste del cliente"
              accent="rose"
            />
            <KpiCard
              title="Aves programadas"
              value={kpiTotalAves.toLocaleString()}
              subtitle="Demanda total solicitada"
              accent="violet"
              className="col-span-2 sm:col-span-1"
            />
          </div>

          {/* Panel de Filtros y Búsqueda de la Programación */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative flex-1 w-full sm:w-auto">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar por N° pedido (PED-2026-001), cliente, RUC u orden de compra..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Filtro por fecha (saca / registro) */}
              <OrderDateFilter value={dateFilter} onChange={setDateFilter} />

              {/* Filtro Estado */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">Todos los Estados</option>
                <option value="BORRADOR">📝 En borrador</option>
                <option value="PREPROGRAMACION">📋 Preprogramado</option>
                <option value="PROGRAMADO">📌 Programado</option>
                <option value="PROGRAMADO_CON_CAMION">🚛 Programado con camión</option>
                <option value="CONFIRMADO">✅ Confirmado (en granja)</option>
                <option value="DESPACHADO">🚚 Despachado (en ruta)</option>
                <option value="TERMINADO">✔ Terminado</option>
                <option value="CANCELADO">❌ Cancelado</option>
                <option value="CON_OBSERVACION">⚠ Con observación</option>
              </select>

              {/* Filtro Zona */}
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">Todas las Zonas</option>
                <option value="METROPOLITANA">Metropolitana</option>
                <option value="NORTE">Norte</option>
                <option value="CENTRO">Centro</option>
                <option value="SUR">Sur</option>
              </select>

              {(searchQuery || statusFilter !== 'ALL' || zoneFilter !== 'ALL' || dateFilter.preset !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setZoneFilter('ALL');
                    setDateFilter(DEFAULT_DATE_FILTER);
                  }}
                  className="px-2.5 py-2 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl font-bold transition-colors"
                  title="Limpiar filtros"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              {canCreateOrders && (
                <Button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(true)}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm shadow-red-600/20"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span>Nuevo pedido</span>
                </Button>
              )}
            </div>
          </div>

          {/* Tabla de Programación de Pedidos */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 text-slate-950 dark:text-slate-100 text-[11px] font-black uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 px-4 whitespace-nowrap">N° Pedido</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Fecha de Pedido</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Saldo (Aves)</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Sexo</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        <ShoppingCart className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                        <div className="font-bold">
                          {orders.length === 0
                            ? 'Aún no hay pedidos registrados'
                            : 'No se encontraron pedidos con los filtros aplicados'}
                        </div>
                        {orders.length === 0 && (
                          <div className="text-[11px] mt-1 text-slate-400">
                            Registre el primer pedido haciendo clic en el botón &quot;+ Nuevo pedido&quot;.
                          </div>
                        )}
                        {canCreateOrders && (
                          <div className="mt-3">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => setIsNewOrderModalOpen(true)}
                              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-sm shadow-red-600/20"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              <span>+ Nuevo pedido</span>
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const eco = deriveEstadoComercial(order);
                      const ecoInfo = ESTADOS_COMERCIALES[eco];

                      return (
                        <tr
                          key={order.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          {/* N° Pedido */}
                          <td className="py-3 px-4 font-mono font-black text-slate-900 dark:text-slate-100 whitespace-nowrap text-xs">
                            {order.order_number}
                          </td>

                          {/* Cliente */}
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-950 dark:text-white">{order.client_name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">Zona {order.zone_code}</span>
                              {order.external_reference && <span>• OC: {order.external_reference}</span>}
                            </div>
                          </td>

                          {/* Fecha de Pedido */}
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs">
                              {formatDateDisplay(order.target_delivery_date)}
                            </span>
                          </td>

                          {/* Saldo (cantidad de aves) */}
                          <td className="py-3 px-4 text-right">
                            <div className="font-mono font-black text-sm text-slate-950 dark:text-white">
                              {order.requested_quantity.toLocaleString()}
                            </div>
                            {order.order_lines && order.order_lines.length > 1 && (
                              <div className="text-[10px] text-slate-400 font-semibold">
                                {order.order_lines.length} líneas
                              </div>
                            )}
                          </td>

                          {/* Sexo */}
                          <td className="py-3 px-4 text-center font-bold text-xs whitespace-nowrap">
                            {order.sex_preference === 'MACHO' && (
                              <span className="text-blue-700 dark:text-blue-400 font-bold">Macho</span>
                            )}
                            {order.sex_preference === 'HEMBRA' && (
                              <span className="text-rose-700 dark:text-rose-400 font-bold">Hembra</span>
                            )}
                            {order.sex_preference === 'MIXTO' && (
                              <span className="text-violet-700 dark:text-violet-400 font-bold">Mixto</span>
                            )}
                            {(!order.sex_preference || order.sex_preference === 'INDISTINTO') && (
                              <span className="text-slate-600 dark:text-slate-400 font-medium">Indistinto</span>
                            )}
                          </td>

                          {/* Estado (flujo unificado de 7 estados) */}
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${ecoInfo.bgColor} ${ecoInfo.color} ${ecoInfo.borderColor}`}
                            >
                              {ecoInfo.label}
                            </span>
                            {order.codigo_aris && (
                              <div className="text-[10px] font-mono font-bold text-violet-700 dark:text-violet-400 mt-0.5">
                                ARIS: {order.codigo_aris}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NUEVO PEDIDO                                                       */}
      {/* ========================================================================= */}
      <NewOrderModal
        isOpen={isNewOrderModalOpen}
        onClose={() => setIsNewOrderModalOpen(false)}
        clients={clients}
        zoneDensities={zoneDensities}
        onOrderCreated={(createdOrder) => {
          const updated = [createdOrder, ...orders];
          setOrders(updated);
          localStorage.setItem('avicola_comercial_orders', JSON.stringify(updated));
        }}
        onOpenNewClient={() => setNewClientModalOpen(true)}
        newlyCreatedClient={newlyCreatedClient}
        sellerFullName={user?.full_name}
        showToast={showToast}
      />

      {/* ========================================================================= */}
      {/* PESTAÑA 3: CATÁLOGO DE CLIENTES Y PUNTOS DE ENTREGA                       */}
      {/* ========================================================================= */}
      {activeTab === 'clientes' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-red-600" />
                Catálogo de Clientes &amp; Puntos de Entrega
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Administra la cartera comercial y coordenadas de entrega de los clientes autorizados.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clientSearchQuery}
                  onChange={(e) => setClientSearchQuery(e.target.value)}
                  placeholder="Buscar razón social, RUC..."
                  className="pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl w-52 text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                value={clientZoneFilter}
                onChange={(e) => setClientZoneFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">Todas las Zonas</option>
                <option value="METROPOLITANA">Metropolitana</option>
                <option value="NORTE">Norte</option>
                <option value="CENTRO">Centro</option>
                <option value="SUR">Sur</option>
              </select>

              <Button
                type="button"
                size="sm"
                onClick={handleOpenNewClientModal}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Nuevo Cliente</span>
              </Button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 text-slate-950 dark:text-slate-100 text-[11px] font-black uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 px-4">Cliente / Contacto</th>
                    <th className="py-3 px-4 whitespace-nowrap">RUC / DNI</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Zona</th>
                    <th className="py-3 px-4">Dirección de Entrega</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Coordenadas GPS</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Estado</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400 italic">
                        No se encontraron clientes con los filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((client) => {
                      const hasCoords = client.latitude != null && client.longitude != null;
                      return (
                        <tr key={client.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-950 dark:text-white">{client.business_name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{client.contact_phone || 'Sin teléfono'}</div>
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {client.tax_id}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <span className="inline-block px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-700 dark:text-slate-300">
                              {client.zone_code}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-[280px]">
                            <span className="line-clamp-2">{client.address || '—'}</span>
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {hasCoords ? (
                              <a
                                href={`https://www.google.com/maps?q=${client.latitude},${client.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10.5px] font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                                title="Ver punto de entrega en Google Maps"
                              >
                                <MapPin className="w-3 h-3" />
                                <span>{Number(client.latitude).toFixed(5)}, {Number(client.longitude).toFixed(5)}</span>
                              </a>
                            ) : (
                              <span className="text-[10.5px] font-bold text-amber-600 dark:text-amber-400" title="Sin coordenadas: el pedido no podrá autocompletar el punto de entrega">
                                Sin coordenadas
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {client.is_active ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">Activo</span>
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400 font-bold">Inactivo</span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditClient(client)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title="Editar ficha del cliente"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {hasCoords && (
                                <a
                                  href={`https://www.google.com/maps?q=${client.latitude},${client.longitude}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  title="Abrir punto de entrega en Google Maps"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium px-1">
            Las coordenadas registradas aquí se cargan automáticamente como punto de entrega al seleccionar el cliente en un pedido.
          </p>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA: MIS TRANSPORTES (SEGUIMIENTO DE RUTA DEL VENDEDOR)               */}
      {/* ========================================================================= */}
      {activeTab === 'monitoreo' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-red-600" />
                Monitoreo de Transportes
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Ruta de las unidades asignadas a {isGestorOrAdmin ? 'los pedidos aprobados' : 'tus pedidos aprobados'}.
              </p>
            </div>
            <span className="text-[11px] font-black px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {transportOrders.length} unidad{transportOrders.length !== 1 ? 'es' : ''} en ruta
            </span>
          </div>

          {transportOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
              <Truck className="w-9 h-9 mx-auto mb-2 text-slate-400" />
              <div className="font-bold text-slate-700 dark:text-slate-200">Aún no hay transportes en ruta</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Cuando el Gestor Comercial apruebe uno de los pedidos y le asigne una unidad, su ruta aparecerá aquí.
              </p>
              <Button
                size="sm"
                className="mt-4 bg-red-600 hover:bg-red-700 text-white font-bold"
                onClick={() => setActiveTab('programacion')}
              >
                Ver mis pedidos
              </Button>
            </div>
          ) : (
            <FlotaGpsMap readOnly orders={transportOrders} showSellerFilter={isGestorOrAdmin} />
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: APROBAR Y ASIGNAR GALPÓN (ACCIÓN DEL GESTOR COMERCIAL)           */}
      {/* ========================================================================= */}
      {okModalOpen && selectedOrderForAction && (
        <Modal
          isOpen={okModalOpen}
          onClose={() => setOkModalOpen(false)}
          title={`Aprobación & Reserva de Pedido [${selectedOrderForAction.order_number}]`}
          size="lg"
        >
          <div className="space-y-4">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Acción del Gestor Comercial:</strong> Al aprobar, se asigna formalmente el galpón de origen
                y se efectúa la reserva en firme de las aves requeridas para saca comercial.
              </div>
            </div>

            {/* Resumen del pedido */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Cliente:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{selectedOrderForAction.client_name}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Fecha Requerida:</span>
                <span className="font-mono font-bold">{formatDateDisplay(selectedOrderForAction.target_delivery_date)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Aves Solicitadas:</span>
                <span className="font-mono font-black text-slate-900 dark:text-slate-100">
                  {selectedOrderForAction.requested_quantity.toLocaleString()} aves
                </span>
                <span className="text-[10px] text-slate-500 block">
                  ~{computeCages(selectedOrderForAction.requested_quantity, selectedOrderForAction.density_birds_per_cage)} jaulas
                  {' '}a {selectedOrderForAction.density_birds_per_cage || DEFAULT_DENSITY} aves/jaula
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Rango de Peso:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {selectedOrderForAction.min_weight_kg.toFixed(2)} - {selectedOrderForAction.max_weight_kg.toFixed(2)} kg
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Sexo Requerido:</span>
                <span className="font-bold">
                  {selectedOrderForAction.sex_preference === 'MACHO' && <span className="text-blue-600">♂ Solo Machos</span>}
                  {selectedOrderForAction.sex_preference === 'HEMBRA' && <span className="text-rose-600">♀ Solo Hembras</span>}
                  {(!selectedOrderForAction.sex_preference || selectedOrderForAction.sex_preference === 'INDISTINTO') && <span className="text-slate-600">⚖️ Indistinto</span>}
                </span>
              </div>
            </div>

            {/* Asignación formal de Galpón y Cantidad */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1">
                  Granja Oficial Asignada *
                </label>
                <select
                  value={okFarmCode}
                  onChange={(e) => setOkFarmCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold"
                >
                  {OFFICIAL_FARMS.map((f) => (
                    <option key={f.code} value={f.code}>
                      {f.code} - {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1">
                  Código de Galpón *
                </label>
                <select
                  value={okBarnCode}
                  onChange={(e) => setOkBarnCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((b) => (
                    <option key={b} value={`G-${String(b).padStart(2, '0')}`}>
                      Galpón G-{String(b).padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1">
                  Cantidad a Reservar *
                </label>
                <Input
                  type="number"
                  value={okAllocatedQtyStr}
                  onChange={(e) => setOkAllocatedQtyStr(e.target.value)}
                  className="text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1">
                  Densidad (Aves / Jaula) *
                </label>
                <Input
                  type="number"
                  min={MIN_DENSITY}
                  max={MAX_DENSITY}
                  step="1"
                  value={okDensityStr}
                  onChange={(e) => setOkDensityStr(e.target.value)}
                  className="text-xs font-mono font-bold"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  {computeCages(parseInt(okAllocatedQtyStr, 10) || 0, parseInt(okDensityStr, 10)).toLocaleString()} jaulas
                  {' '}• rango {MIN_DENSITY}-{MAX_DENSITY}
                </p>
              </div>
            </div>

            {/* Live Stock del Galpón en el Modal Dar OK */}
            {okBarnAvailability && (
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <span className="font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-600" />
                    Estado de Galpón [{okFarmCode} - {okBarnCode}]:
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                    <span className="text-slate-600 dark:text-slate-400">
                      Conteo Físico: <strong>{okBarnAvailability.physical_count.toLocaleString()}</strong>
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      Ya reservadas: <strong>{(okBarnAvailability.reserved_count || 0).toLocaleString()}</strong>
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-black text-xs">
                      Saldo Libre: {okBarnAvailability.barn_balance_available.toLocaleString()} aves
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      Peso hoy: <strong>{okBarnAvailability.average_weight_today_g ?? okBarnAvailability.average_weight_g ?? '--'} g</strong>
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      Peso ayer: <strong>{okBarnAvailability.average_weight_yesterday_g ?? '--'} g</strong>
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                      Sexo: {okBarnAvailability.sex}
                    </span>
                    {okBarnAvailability.barn_balance_available < 2000 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        Stock bajo (&lt; 2,000 aves)
                      </span>
                    )}
                  </div>
                </div>

                {/* Si el galpón está con saldo bajo o listo para liquidar, botón de cierre formal */}
                {okBarnAvailability.barn_balance_available < 2000 && (
                  <div className="p-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-lg flex items-center justify-between gap-2 text-xs">
                    <span className="text-amber-900 dark:text-amber-200 font-bold">
                      Galpón con saldo residual ({okBarnAvailability.barn_balance_available.toLocaleString()} aves). ¿Deseas cerrarlo formalmente?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCloseBarn(okBarnAvailability.barn_id, okFarmCode, okBarnCode)}
                      className="px-2.5 py-1 text-[11px] font-black bg-rose-600 hover:bg-rose-700 text-white rounded-md whitespace-nowrap shadow-xs"
                    >
                      Cerrar Galpón (Fin de Saca)
                    </button>
                  </div>
                )}

                {/* Advertencia si la cantidad a reservar supera el saldo disponible */}
                {(parseInt(okAllocatedQtyStr, 10) || 0) > okBarnAvailability.barn_balance_available && (
                  <div className="p-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-lg flex flex-col gap-1.5 text-xs">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                      <span className="text-rose-900 dark:text-rose-200 font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                        Cantidad a reservar ({(parseInt(okAllocatedQtyStr, 10) || 0).toLocaleString()} aves) excede el saldo disponible ({okBarnAvailability.barn_balance_available.toLocaleString()} aves).
                      </span>
                      {okBarnAvailability.barn_balance_available > 0 && (
                        <button
                          type="button"
                          onClick={() => setOkAllocatedQtyStr(String(okBarnAvailability.barn_balance_available))}
                          className="px-2 py-0.5 text-[10px] font-black bg-rose-600 hover:bg-rose-700 text-white rounded-md whitespace-nowrap shadow-xs"
                        >
                          Ajustar a {okBarnAvailability.barn_balance_available.toLocaleString()} aves
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Advertencia de Incompatibilidad de Sexo (Un galpón MIXTO es compatible con Macho y Hembra) */}
                {selectedOrderForAction.sex_preference &&
                  selectedOrderForAction.sex_preference !== 'INDISTINTO' &&
                  selectedOrderForAction.sex_preference !== 'MIXTO' &&
                  okBarnAvailability.sex !== 'MIXTO' &&
                  okBarnAvailability.sex !== selectedOrderForAction.sex_preference && (
                    <div className="p-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-lg flex items-center gap-1.5 text-xs text-rose-900 dark:text-rose-200 font-bold">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        Incompatibilidad de Sexo: El pedido exige <strong>{selectedOrderForAction.sex_preference}</strong>, pero el galpón [{okBarnCode}] tiene aves <strong>{okBarnAvailability.sex}</strong>.
                      </span>
                    </div>
                  )}
              </div>
            )}

            {/* Observación / Constancia de Aprobación */}
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1">
                Constancia u Observación del Gestor Comercial
              </label>
              <textarea
                rows={2}
                value={okObservation}
                onChange={(e) => setOkObservation(e.target.value)}
                className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setOkModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                onClick={handleConfirmDarOk}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
              >
                <CheckCircle2 className="w-4 h-4 mr-1.5" />
                <span>Aprobar &amp; Reservar Saca</span>
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: OBSERVAR PEDIDO (GESTOR COMERCIAL)                               */}
      {/* ========================================================================= */}
      {observarModalOpen && selectedOrderForAction && (
        <Modal
          isOpen={observarModalOpen}
          onClose={() => setObservarModalOpen(false)}
          title={`Observar Pedido [${selectedOrderForAction.order_number}]`}
          size="md"
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Indique al vendedor el motivo de la observación (ej. rango de peso no disponible en fecha, propuesta de fecha alternativa o entrega fraccionada):
            </p>

            <textarea
              rows={4}
              placeholder="Ej: El galpón solicitado no cuenta con aves en rango 2.2-2.4 kg para el jueves. Se sugiere rango 2.0-2.2 kg o mover la saca al sábado 08..."
              value={observationText}
              onChange={(e) => setObservationText(e.target.value)}
              className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              required
            />

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setObservarModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                onClick={handleConfirmObservar}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
              >
                Enviar Observación al Vendedor
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: DETALLE COMPLETO Y TRAZABILIDAD DEL PEDIDO                       */}
      {/* ========================================================================= */}
      {detailModalOpen && selectedOrderForAction && (
        <Modal
          isOpen={detailModalOpen}
          onClose={() => setDetailModalOpen(false)}
          title={`Detalle de Pedido: ${selectedOrderForAction.order_number}`}
          size="md"
        >
          <div className="space-y-3.5 text-xs">
            <div className="flex items-start justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="font-extrabold text-slate-950 dark:text-white text-sm block">
                  {selectedOrderForAction.client_name}
                </span>
                <span className="font-mono font-bold text-[10.5px] text-slate-500 dark:text-slate-400">
                  RUC: {selectedOrderForAction.client_tax_id || 'No registrado'}
                </span>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                  selectedOrderForAction.status === 'APROBADO_RESERVADO'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : selectedOrderForAction.status === 'CON_OBSERVACION'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    : selectedOrderForAction.status === 'CANCELADO'
                    ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }`}
              >
                {selectedOrderForAction.status === 'APROBADO_RESERVADO' && 'Aprobado'}
                {selectedOrderForAction.status === 'CON_OBSERVACION' && 'Observado'}
                {selectedOrderForAction.status === 'CANCELADO' && 'Cancelado'}
                {selectedOrderForAction.status === 'REGISTRADO' && 'Por aprobar'}
                {selectedOrderForAction.status === 'BORRADOR' && 'Borrador'}
                {selectedOrderForAction.status === 'DESPACHADO' && 'Despachado'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="text-slate-500 block">Vendedor Comercial:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {selectedOrderForAction.seller_full_name || selectedOrderForAction.seller_username || 'No registrado'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Zona de Entrega:</span>
                <span className="font-bold">Zona {selectedOrderForAction.zone_code}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Fecha Requerida:</span>
                <span className="font-mono font-bold">{formatDateDisplay(selectedOrderForAction.target_delivery_date)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Requisito de Sexo:</span>
                <span className="font-bold">
                  {selectedOrderForAction.sex_preference === 'MACHO' && <span className="text-blue-600">♂ Solo Machos</span>}
                  {selectedOrderForAction.sex_preference === 'HEMBRA' && <span className="text-rose-600">♀ Solo Hembras</span>}
                  {(!selectedOrderForAction.sex_preference || selectedOrderForAction.sex_preference === 'INDISTINTO') && <span className="text-slate-600">⚖️ Indistinto</span>}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Cantidad Solicitada:</span>
                <span className="font-mono font-black text-slate-950 dark:text-white">
                  {selectedOrderForAction.requested_quantity.toLocaleString()} aves
                </span>
                {selectedOrderForAction.allocated_quantity > 0 && (
                  <span className="text-[10px] text-emerald-600 block">
                    Asignadas: {selectedOrderForAction.allocated_quantity.toLocaleString()}
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500 block">Rango de Peso:</span>
                <span className="font-mono font-bold">
                  {selectedOrderForAction.min_weight_kg.toFixed(2)} - {selectedOrderForAction.max_weight_kg.toFixed(2)} kg
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Densidad de Carga:</span>
                <span className="font-mono font-bold">
                  {selectedOrderForAction.density_birds_per_cage || DEFAULT_DENSITY} aves/jaula
                </span>
                <span className="text-[10px] text-slate-400 block">
                  ~{selectedOrderForAction.estimated_cages || computeCages(selectedOrderForAction.requested_quantity, selectedOrderForAction.density_birds_per_cage)} jaulas
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Galpón Asignado:</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {selectedOrderForAction.assigned_farm_code
                    ? `${selectedOrderForAction.assigned_farm_code} - ${selectedOrderForAction.assigned_barn_code}`
                    : 'Aún no asignado'}
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-slate-500 block font-bold mb-0.5">Punto de Entrega</span>
              <p className="text-slate-800 dark:text-slate-200">
                {selectedOrderForAction.delivery_address || 'No registrado'}
              </p>
              {selectedOrderForAction.delivery_latitude != null && selectedOrderForAction.delivery_longitude != null && (
                <a
                  href={`https://www.google.com/maps?q=${selectedOrderForAction.delivery_latitude},${selectedOrderForAction.delivery_longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-blue-700 dark:text-blue-400 hover:underline mt-1"
                >
                  <MapPin className="w-3 h-3" />
                  Ver en Google Maps
                </a>
              )}
            </div>

            {selectedOrderForAction.transport_assigned && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900">
                <span className="text-blue-900 dark:text-blue-300 block font-bold mb-0.5">Transporte Asignado</span>
                <p className="text-slate-800 dark:text-slate-200">
                  {selectedOrderForAction.transport_plate || 'Sin placa'}
                  {selectedOrderForAction.transport_driver_name ? ` · ${selectedOrderForAction.transport_driver_name}` : ''}
                </p>
                {selectedOrderForAction.loading_slot_time && (
                  <p className="text-[10.5px] font-mono text-blue-700 dark:text-blue-300">
                    Ventana de carga: {selectedOrderForAction.loading_slot_time}
                  </p>
                )}
              </div>
            )}

            {selectedOrderForAction.gestor_observation && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl space-y-1">
                <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" />
                  <span>Observación del Gestor Comercial ({selectedOrderForAction.gestor_username || 'Gestor'}):</span>
                </div>
                <p className="text-amber-800 dark:text-amber-300">
                  {selectedOrderForAction.gestor_observation}
                </p>
              </div>
            )}

            {selectedOrderForAction.notes && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 block font-bold mb-0.5">Notas del Vendedor:</span>
                <p className="text-slate-700 dark:text-slate-300">{selectedOrderForAction.notes}</p>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => setDetailModalOpen(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL: REGISTRAR NUEVO CLIENTE EN CATÁLOGO (+ NUEVO CLIENTE)              */}
      {/* ========================================================================= */}
      <NewClientModal
        isOpen={newClientModalOpen}
        onClose={() => setNewClientModalOpen(false)}
        clients={clients}
        onClientCreated={(created) => {
          const updated = [created, ...clients];
          setClients(updated);
          localStorage.setItem('avicola_comercial_clients', JSON.stringify(updated));
          setNewlyCreatedClient(created);
          showToast(`Cliente "${created.business_name}" registrado exitosamente.`);
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: EDITAR FICHA DE CLIENTE (INCLUYE DIRECCIÓN Y COORDENADAS)           */}
      {/* ========================================================================= */}
      <EditClientModal
        isOpen={editClientModalOpen}
        onClose={() => {
          setEditClientModalOpen(false);
          setEditingClient(null);
        }}
        client={editingClient}
        onClientUpdated={(updatedClient) => {
          const updatedList = clients.map((c) => (c.id === updatedClient.id ? updatedClient : c));
          setClients(updatedList);
          localStorage.setItem('avicola_comercial_clients', JSON.stringify(updatedList));
          showToast(`✔ Ficha del cliente "${updatedClient.business_name}" actualizada.`);
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: SEGUIMIENTO DE RUTA DEL TRANSPORTE (VENDEDOR, SOLO LECTURA)        */}
      {/* ========================================================================= */}
      <TrackingRouteModal
        order={trackingOrder}
        onClose={() => setTrackingOrder(null)}
      />
    </div>
  );
};
