import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Search,
  Sparkles,
  Warehouse,
  Building2,
  Eye,
  Check,
  CheckCircle2,
  Layers,
  Filter,
  X,
  AlertTriangle,
  Scale,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { apiClient } from '@/lib/api';
import {
  clampDensity,
  computeCages,
  DEFAULT_DENSITY,
  DEFAULT_ZONE_DENSITIES,
  deriveEstadoComercial,
  ESTADO_COMERCIAL_META,
  getOrderLines,
  MAX_DENSITY,
  MIN_DENSITY,
  MIN_DENSITY_MACHO,
  MIN_DENSITY_HEMBRA,
  getMinDensityForSex,
  OrderLine,
  OrderUpdatePayload,
  resolveZoneDensity,
  SalesOrder,
  SexPreference,
  ZoneCageDensity,
} from '@/types/comercial';
import { TablaGeneralSaldoItem, getBarnSexBreakdown } from '@/types/pecuaria';

interface EditableLineDraft {
  id: string;
  birdsStr: string;
  cagesStr: string;
  densityStr: string;
  sexPreference: SexPreference;
  minWeightStr: string;
  maxWeightStr: string;
  notes: string;
  lastEdited: 'birds' | 'cages';
  farmCode: string;
  barnCode: string;
  reservedStr: string;
}

interface PedidosPanelProps {
  orders: SalesOrder[];
  pecuariaItems: TablaGeneralSaldoItem[];
  onOrdersSynced: () => Promise<void> | void;
  onApproveOrder: (order: SalesOrder) => void;
  onObserveOrder?: (order: SalesOrder) => void;
  onShowToast: (message: string) => void;
}

const formatDateShort = (dateStr?: string | null): string => {
  if (!dateStr) return '-';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const formatCreatedAt = (iso?: string | null): string => {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy}, ${hh}:${min}`;
};

const toEditableLine = (
  line?: Partial<OrderLine>,
  idx = 0,
  defaultFarm = '',
  defaultBarn = ''
): EditableLineDraft => {
  const density = clampDensity(line?.density_birds_per_cage ?? DEFAULT_DENSITY);
  const birds = line?.requested_quantity ? Number(line.requested_quantity) : 0;
  const cages = line?.cages ?? (birds > 0 ? computeCages(birds, density) : 0);
  const sex = (line?.sex_preference as SexPreference) || 'MACHO';
  const farmCode = line?.assigned_farm_code || defaultFarm || '';
  const barnCode = line?.assigned_barn_code || defaultBarn || '';
  const reserved =
    line?.reserved_quantity !== undefined && line?.reserved_quantity !== null
      ? String(line.reserved_quantity)
      : birds > 0
      ? String(birds)
      : '';

  return {
    id: line?.id || `line-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    birdsStr: birds > 0 ? String(birds) : '',
    cagesStr: cages > 0 ? String(cages) : '',
    densityStr: String(density),
    sexPreference: sex,
    minWeightStr: line?.min_weight_kg ? String(line.min_weight_kg) : sex === 'HEMBRA' ? '2.15' : '',
    maxWeightStr: line?.max_weight_kg ? String(line.max_weight_kg) : sex === 'HEMBRA' ? '2.35' : '',
    notes: line?.notes || '',
    lastEdited: 'cages',
    farmCode,
    barnCode,
    reservedStr: reserved,
  };
};

/**
 * Apartado de Pedidos en Gestión Comercial:
 * muestra los pedidos generados por los vendedores para que el Gestor Comercial
 * los complete (granja, galpón, líneas), los programe (pasando a Programado y a
 * Programación de saca / Control de Flota) o gestione ARIS / cancelaciones.
 */
export const PedidosPanel: React.FC<PedidosPanelProps> = ({
  orders,
  pecuariaItems,
  onOrdersSynced,
  onApproveOrder,
  onObserveOrder,
  onShowToast,
}) => {
  const [zoneDensities, setZoneDensities] = useState<ZoneCageDensity[]>(DEFAULT_ZONE_DENSITIES);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [sellerFilter, setSellerFilter] = useState('ALL');
  const [transportFilter, setTransportFilter] = useState('ALL');
  const [arisFilter, setArisFilter] = useState('ALL');

  // Modal Completar / Editar pedido (multilínea + granja/galpón)
  const [editingOrder, setEditingOrder] = useState<SalesOrder | null>(null);
  const [formSellerName, setFormSellerName] = useState('');
  const [formClientName, setFormClientName] = useState('');
  const [formZoneCode, setFormZoneCode] = useState('METROPOLITANA');
  const [formTargetDate, setFormTargetDate] = useState('');
  const [formFarmCode, setFormFarmCode] = useState('');
  const [formBarnCode, setFormBarnCode] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formLines, setFormLines] = useState<EditableLineDraft[]>([toEditableLine()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Modal de consulta de saldos y selección de granja/galpón en vivo
  const [saldosModalOpen, setSaldosModalOpen] = useState(false);
  const [saldosTargetLineIdx, setSaldosTargetLineIdx] = useState<number | null>(null);
  const [saldoSearch, setSaldoSearch] = useState('');
  const [saldoZoneFilter, setSaldoZoneFilter] = useState('ALL');
  const [saldoFarmFilter, setSaldoFarmFilter] = useState('ALL');
  const [saldoSexFilter, setSaldoSexFilter] = useState('ALL');
  const [saldoOnlyAvailable, setSaldoOnlyAvailable] = useState(true);

  useEffect(() => {
    let active = true;
    apiClient<ZoneCageDensity[]>('/admin/zone-densities')
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) setZoneDensities(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Granjas y galpones operativos disponibles desde Saldos por Galpón
  const operationalItems = useMemo(
    () => pecuariaItems.filter((p) => !p.is_closed && p.barn_status !== 'CERRADO'),
    [pecuariaItems]
  );

  const farmChoices = useMemo(() => {
    const map = new Map<string, string>();
    operationalItems.forEach((p) => {
      if (p.farm_code && !map.has(p.farm_code)) {
        map.set(p.farm_code, p.farm_name || p.farm_code);
      }
    });
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [operationalItems]);

  const barnChoicesForSelectedFarm = useMemo(
    () =>
      operationalItems
        .filter((p) => p.farm_code === formFarmCode)
        .sort((a, b) => (a.barn_code || '').localeCompare(b.barn_code || '')),
    [operationalItems, formFarmCode]
  );

  const totalFormBirds = useMemo(() => {
    return formLines.reduce((acc, l) => {
      const cages = parseInt(l.cagesStr, 10) || 0;
      const density = parseInt(l.densityStr, 10) || getMinDensityForSex(l.sexPreference);
      return acc + (parseInt(l.birdsStr, 10) || cages * density);
    }, 0);
  }, [formLines]);

  const totalFormReserved = useMemo(() => {
    return formLines.reduce((acc, l) => {
      const birds = parseInt(l.birdsStr, 10) || 0;
      const res = parseInt(l.reservedStr, 10);
      return acc + (Number.isFinite(res) && res >= 0 ? res : birds);
    }, 0);
  }, [formLines]);

  const currentlySelectedBarn = useMemo(() => {
    if (!formFarmCode || !formBarnCode) return null;
    return (
      operationalItems.find(
        (p) => p.farm_code === formFarmCode && p.barn_code === formBarnCode
      ) || null
    );
  }, [operationalItems, formFarmCode, formBarnCode]);

  const saldoZones = useMemo(() => {
    const set = new Set<string>();
    operationalItems.forEach((p) => {
      if (p.farm_zone) set.add(p.farm_zone);
    });
    return Array.from(set).sort();
  }, [operationalItems]);

  const filteredSaldos = useMemo(() => {
    const q = saldoSearch.trim().toLowerCase();
    const activeFarm =
      saldosTargetLineIdx !== null && formLines[saldosTargetLineIdx]
        ? formLines[saldosTargetLineIdx].farmCode
        : formFarmCode;
    const activeBarn =
      saldosTargetLineIdx !== null && formLines[saldosTargetLineIdx]
        ? formLines[saldosTargetLineIdx].barnCode
        : formBarnCode;

    return operationalItems
      .filter((p) => {
        if (saldoOnlyAvailable && (p.barn_balance_available || 0) <= 0) return false;
        if (saldoZoneFilter !== 'ALL' && p.farm_zone !== saldoZoneFilter) return false;
        if (saldoFarmFilter !== 'ALL' && p.farm_code !== saldoFarmFilter) return false;
        if (saldoSexFilter !== 'ALL' && p.sex !== saldoSexFilter) return false;
        if (q) {
          const matchCode = (p.farm_code || '').toLowerCase().includes(q);
          const matchName = (p.farm_name || '').toLowerCase().includes(q);
          const matchBarn = (p.barn_code || '').toLowerCase().includes(q);
          const matchZone = (p.farm_zone || '').toLowerCase().includes(q);
          if (!matchCode && !matchName && !matchBarn && !matchZone) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const isCurrentA = a.farm_code === activeFarm && a.barn_code === activeBarn;
        const isCurrentB = b.farm_code === activeFarm && b.barn_code === activeBarn;
        if (isCurrentA) return -1;
        if (isCurrentB) return 1;
        return (b.barn_balance_available || 0) - (a.barn_balance_available || 0);
      });
  }, [
    operationalItems,
    saldoOnlyAvailable,
    saldoZoneFilter,
    saldoFarmFilter,
    saldoSexFilter,
    saldoSearch,
    saldosTargetLineIdx,
    formLines,
    formFarmCode,
    formBarnCode,
  ]);

  const handleOpenSaldosForLine = (lineIdx: number) => {
    setSaldosTargetLineIdx(lineIdx);
    const targetLine = formLines[lineIdx];
    if (targetLine) {
      if (targetLine.sexPreference === 'MACHO') {
        setSaldoSexFilter('MACHO');
      } else if (targetLine.sexPreference === 'HEMBRA') {
        setSaldoSexFilter('HEMBRA');
      } else {
        setSaldoSexFilter('ALL');
      }
    }
    setSaldosModalOpen(true);
  };

  const handleSelectBarnFromSaldos = (item: TablaGeneralSaldoItem) => {
    if (saldosTargetLineIdx !== null && formLines[saldosTargetLineIdx]) {
      const idx = saldosTargetLineIdx;
      setFormLines((prev) =>
        prev.map((line, i) => {
          if (i !== idx) return line;
          return {
            ...line,
            farmCode: item.farm_code,
            barnCode: item.barn_code,
          };
        })
      );
      if (idx === 0 || !formFarmCode) {
        setFormFarmCode(item.farm_code);
        setFormBarnCode(item.barn_code);
      }
      onShowToast(
        `✅ Galpón asignado a Línea ${idx + 1}: Granja [${item.farm_code} - ${item.farm_name}] Galpón [${item.barn_code}] (${(item.barn_balance_available || 0).toLocaleString()} aves disp.).`
      );
    } else {
      setFormFarmCode(item.farm_code);
      setFormBarnCode(item.barn_code);
      setFormLines((prev) =>
        prev.map((l) => ({
          ...l,
          farmCode: l.farmCode || item.farm_code,
          barnCode: l.barnCode || item.barn_code,
        }))
      );
      onShowToast(
        `✅ Galpón seleccionado: Granja [${item.farm_code} - ${item.farm_name}] Galpón [${item.barn_code}] (${(item.barn_balance_available || 0).toLocaleString()} aves disponibles).`
      );
    }
    setSaldosModalOpen(false);
  };

  // El gestor comercial solo ve pedidos enviados por vendedores (excluye borradores)
  const submittedOrders = useMemo(
    () => orders.filter((o) => o.status !== 'BORRADOR'),
    [orders]
  );

  const filterOptions = useMemo(() => {
    const clientNames = new Set<string>();
    const zones = new Set<string>();
    const sellers = new Set<string>();
    submittedOrders.forEach((o) => {
      if (o.client_name) clientNames.add(o.client_name);
      if (o.zone_code) zones.add(o.zone_code);
      const sellerLabel = (o.seller_full_name || o.seller_username || '').trim();
      if (sellerLabel) sellers.add(sellerLabel);
    });
    return {
      clients: Array.from(clientNames).sort((a, b) => a.localeCompare(b)),
      zones: Array.from(zones).sort((a, b) => a.localeCompare(b)),
      sellers: Array.from(sellers).sort((a, b) => a.localeCompare(b)),
    };
  }, [submittedOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submittedOrders.filter((order) => {
      const sellerLabel = (order.seller_full_name || order.seller_username || '').trim();
      const orderDate = (order.target_delivery_date || '').slice(0, 10);

      if (q) {
        const match =
          (order.client_name || '').toLowerCase().includes(q) ||
          (order.order_number || '').toLowerCase().includes(q) ||
          (order.codigo_aris || '').toLowerCase().includes(q) ||
          (order.transport_plate || '').toLowerCase().includes(q) ||
          (order.assigned_farm_code || order.suggested_farm_code || '').toLowerCase().includes(q) ||
          sellerLabel.toLowerCase().includes(q);
        if (!match) return false;
      }

      if (dateFrom && orderDate < dateFrom) return false;
      if (dateTo && orderDate > dateTo) return false;
      if (clientFilter !== 'ALL' && order.client_name !== clientFilter) return false;
      if (zoneFilter !== 'ALL' && order.zone_code !== zoneFilter) return false;
      if (sellerFilter !== 'ALL' && sellerLabel !== sellerFilter) return false;
      if (transportFilter === 'WITH' && !order.transport_assigned) return false;
      if (transportFilter === 'WITHOUT' && order.transport_assigned) return false;
      if (arisFilter === 'WITH' && !order.codigo_aris) return false;
      if (arisFilter === 'WITHOUT' && order.codigo_aris) return false;

      if (statusFilter !== 'ALL') {
        if (statusFilter === 'CON_OBSERVACION') {
          if (order.status !== 'CON_OBSERVACION') return false;
        } else if (deriveEstadoComercial(order) !== statusFilter) {
          return false;
        }
      }

      return true;
    });
  }, [
    submittedOrders,
    searchQuery,
    dateFrom,
    dateTo,
    clientFilter,
    statusFilter,
    zoneFilter,
    sellerFilter,
    transportFilter,
    arisFilter,
  ]);

  const activeCount = useMemo(
    () => filteredOrders.filter((o) => o.status !== 'CANCELADO').length,
    [filteredOrders]
  );

  const handleClearFilters = () => {
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
    setClientFilter('ALL');
    setStatusFilter('ALL');
    setZoneFilter('ALL');
    setSellerFilter('ALL');
    setTransportFilter('ALL');
    setArisFilter('ALL');
  };

  const openCompleteOrEditModal = (order: SalesOrder, initialError: string | null = null) => {
    setEditingOrder(order);
    setFormSellerName((order.seller_full_name || order.seller_username || 'Sin vendedor').trim());
    setFormClientName(order.client_name || '');
    setFormZoneCode(order.zone_code || 'METROPOLITANA');
    setFormTargetDate((order.target_delivery_date || '').slice(0, 10));
    const initialFarm =
      order.assigned_farm_code || order.suggested_farm_code || farmChoices[0]?.code || '';
    const matchingBarn = operationalItems.find(
      (p) =>
        p.farm_code === initialFarm &&
        p.barn_code === (order.assigned_barn_code || order.suggested_barn_code)
    );
    const fallbackBarn = operationalItems.find((p) => p.farm_code === initialFarm);
    const defBarn =
      order.assigned_barn_code ||
      order.suggested_barn_code ||
      matchingBarn?.barn_code ||
      fallbackBarn?.barn_code ||
      '';

    setFormFarmCode(initialFarm);
    setFormBarnCode(defBarn);
    setFormNotes(order.notes || '');

    const rawLines = getOrderLines(order);
    setFormLines(
      rawLines.map((l, i) =>
        toEditableLine(
          l,
          i,
          l.assigned_farm_code || initialFarm,
          l.assigned_barn_code || defBarn
        )
      )
    );
    setFormError(initialError);
  };

  const handleFarmSelectionChange = (nextFarm: string) => {
    setFormFarmCode(nextFarm);
    const firstBarn = operationalItems.find((p) => p.farm_code === nextFarm);
    const bCode = firstBarn?.barn_code || '';
    setFormBarnCode(bCode);
    // Asignar también a las líneas existentes si no tenían galpón
    setFormLines((prev) =>
      prev.map((l) => ({
        ...l,
        farmCode: l.farmCode || nextFarm,
        barnCode: l.barnCode || bCode,
      }))
    );
  };

  const updateLine = (
    idx: number,
    field:
      | 'birdsStr'
      | 'cagesStr'
      | 'densityStr'
      | 'sexPreference'
      | 'minWeightStr'
      | 'maxWeightStr'
      | 'notes'
      | 'farmCode'
      | 'barnCode'
      | 'reservedStr',
    value: string
  ) => {
    setFormLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next: EditableLineDraft = { ...line, [field]: value } as EditableLineDraft;

        if (field === 'farmCode') {
          next.farmCode = value;
          const firstBarn = operationalItems.find((p) => p.farm_code === value);
          next.barnCode = firstBarn?.barn_code || '';
        } else if (field === 'barnCode') {
          next.barnCode = value;
        } else if (field === 'reservedStr') {
          next.reservedStr = value;
        } else if (field === 'sexPreference') {
          const newSex = value as SexPreference;
          next.sexPreference = newSex;
          const minD = getMinDensityForSex(newSex);
          let d = parseInt(next.densityStr, 10) || minD;
          if (d < minD) {
            d = minD;
            next.densityStr = String(minD);
          }
          const cages = parseInt(next.cagesStr, 10) || 0;
          const newBirds = cages > 0 ? cages * d : 0;
          next.birdsStr = String(newBirds);
          next.reservedStr = String(newBirds);
        } else if (field === 'cagesStr') {
          next.lastEdited = 'cages';
          next.cagesStr = value;
          const cages = parseInt(value, 10) || 0;
          const minD = getMinDensityForSex(next.sexPreference);
          const density = parseInt(next.densityStr, 10) || minD;
          const newBirds = cages > 0 ? cages * density : 0;
          next.birdsStr = String(newBirds);
          next.reservedStr = String(newBirds);
        } else if (field === 'densityStr') {
          next.densityStr = value;
          const density = parseInt(value, 10) || 0;
          const cages = parseInt(next.cagesStr, 10) || 0;
          const newBirds = cages > 0 && density > 0 ? cages * density : 0;
          next.birdsStr = String(newBirds);
          next.reservedStr = String(newBirds);
        } else if (field === 'birdsStr') {
          next.lastEdited = 'birds';
          const birds = parseInt(value, 10) || 0;
          const density = parseInt(next.densityStr, 10) || getMinDensityForSex(next.sexPreference);
          next.cagesStr = birds > 0 ? String(Math.ceil(birds / density)) : '';
          next.reservedStr = String(birds);
        }
        return next;
      })
    );
  };

  const addLine = () => {
    const defaultDensity = resolveZoneDensity(zoneDensities, formZoneCode, 'MACHO');
    const firstLine = formLines[0];
    const defFarm = firstLine?.farmCode || formFarmCode || farmChoices[0]?.code || '';
    const firstBarnOfFarm = operationalItems.find((p) => p.farm_code === defFarm);
    const defBarn = firstLine?.barnCode || formBarnCode || firstBarnOfFarm?.barn_code || '';

    setFormLines((prev) => [
      ...prev,
      toEditableLine(
        {
          density_birds_per_cage: defaultDensity,
          sex_preference: 'MACHO',
          min_weight_kg: 2.2,
          max_weight_kg: 2.5,
          assigned_farm_code: defFarm,
          assigned_barn_code: defBarn,
        },
        prev.length,
        defFarm,
        defBarn
      ),
    ]);
  };

  const removeLine = (idx: number) => {
    setFormLines((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const modalTotals = useMemo(() => {
    return formLines.reduce(
      (acc, l) => {
        const birds = parseInt(l.birdsStr, 10) || 0;
        const density = clampDensity(parseInt(l.densityStr, 10) || DEFAULT_DENSITY);
        const cages = birds > 0 ? computeCages(birds, density) : parseInt(l.cagesStr, 10) || 0;
        const reserved = parseInt(l.reservedStr, 10);
        const safeReserved = Number.isFinite(reserved) && reserved >= 0 ? reserved : birds;
        return {
          birds: acc.birds + birds,
          cages: acc.cages + cages,
          reserved: acc.reserved + safeReserved,
        };
      },
      { birds: 0, cages: 0, reserved: 0 }
    );
  }, [formLines]);

  const submitModal = async (andProgram: boolean) => {
    if (!editingOrder) return;
    setFormError(null);

    if (!formTargetDate) {
      setFormError('Indica la fecha solicitada de atención.');
      return;
    }

    const builtLines: OrderLine[] = [];
    for (let i = 0; i < formLines.length; i++) {
      const l = formLines[i];
      const cages = parseInt(l.cagesStr, 10) || 0;
      if (cages <= 0) {
        setFormError(`Línea ${i + 1}: el Nro. de jabas debe ser mayor a 0.`);
        return;
      }
      const minD = getMinDensityForSex(l.sexPreference);
      const densityNum = parseInt(l.densityStr, 10) || minD;
      if (densityNum < minD || densityNum > MAX_DENSITY) {
        setFormError(
          `Línea ${i + 1}: la densidad mínima para ${l.sexPreference === 'HEMBRA' ? 'Hembras es 10' : 'Machos es 8'} aves/jaba (máximo ${MAX_DENSITY}).`
        );
        return;
      }
      const birds = cages * densityNum;
      const minW = parseFloat(l.minWeightStr) || 0;
      const maxW = parseFloat(l.maxWeightStr) || 0;
      if (birds <= 0) {
        setFormError(`Línea ${i + 1}: la cantidad calculada de aves debe ser mayor a 0.`);
        return;
      }
      if (l.sexPreference === 'HEMBRA' && (minW <= 0 || maxW < minW)) {
        setFormError(`Línea ${i + 1}: verifica el rango de peso mínimo y máximo.`);
        return;
      }

      const lineFarm = l.farmCode || formFarmCode;
      const lineBarn = l.barnCode || formBarnCode;
      if ((andProgram || editingOrder.status === 'REGISTRADO') && (!lineFarm || !lineBarn)) {
        setFormError(`Línea ${i + 1}: debes asignar la granja y el galpón de origen.`);
        return;
      }

      const resVal = parseInt(l.reservedStr, 10);
      const safeReserved = Number.isFinite(resVal) && resVal >= 0 ? resVal : birds;

      builtLines.push({
        id: l.id,
        requested_quantity: birds,
        cages: cages,
        density_birds_per_cage: densityNum,
        sex_preference: l.sexPreference,
        min_weight_kg: minW,
        max_weight_kg: maxW,
        notes: l.notes.trim() || undefined,
        assigned_farm_code: lineFarm || undefined,
        assigned_barn_code: lineBarn || undefined,
        reserved_quantity: safeReserved,
      });
    }

    const primaryFarm = builtLines[0]?.assigned_farm_code || formFarmCode;
    const primaryBarn = builtLines[0]?.assigned_barn_code || formBarnCode;
    const totalReserved = builtLines.reduce((acc, l) => acc + (l.reserved_quantity || 0), 0);

    setSavingOrder(true);
    try {
      const updatePayload: OrderUpdatePayload = {
        target_delivery_date: formTargetDate,
        farm_code: primaryFarm || undefined,
        barn_code: primaryBarn || undefined,
        allocated_quantity: totalReserved || modalTotals.birds,
        notes: formNotes.trim() || undefined,
        order_lines: builtLines,
      };
      await apiClient(`/comercial/orders/${editingOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify(updatePayload),
      });

      if (andProgram) {
        const primaryDensity = builtLines[0]?.density_birds_per_cage || DEFAULT_DENSITY;
        const distinctBarns = Array.from(
          new Set(
            builtLines
              .filter((l) => l.assigned_farm_code && l.assigned_barn_code)
              .map((l) => `${l.assigned_farm_code} - ${l.assigned_barn_code}`)
          )
        );
        const barnsLabel =
          distinctBarns.length > 1
            ? `${distinctBarns.length} galpones (${distinctBarns.join(', ')})`
            : distinctBarns[0] || `${primaryFarm} - ${primaryBarn}`;

        await apiClient<SalesOrder>(`/comercial/orders/${editingOrder.id}/dar-ok`, {
          method: 'POST',
          body: JSON.stringify({
            farm_code: primaryFarm,
            barn_code: primaryBarn,
            allocated_quantity: totalReserved || modalTotals.birds,
            density_birds_per_cage: primaryDensity,
            observation: `Pedido completado y programado con ${builtLines.length} línea(s) en ${barnsLabel}. Reserva para Pecuaria: ${totalReserved.toLocaleString()} aves.`,
          }),
        });
        onShowToast(
          `Pedido ${editingOrder.order_number} completado y programado en ${barnsLabel}. Se notificaron ${totalReserved.toLocaleString()} aves en reserva a Pecuaria.`
        );
      } else {
        onShowToast(
          `Datos del pedido ${editingOrder.order_number} guardados con éxito (${totalReserved.toLocaleString()} aves en reserva para Pecuaria).`
        );
      }

      setEditingOrder(null);
      await onOrdersSynced();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo procesar el pedido.');
    } finally {
      setSavingOrder(false);
    }
  };

  /** Programa un pedido en Preprogramado que ya tiene granja y galpón completados. */
  const handleProgramOrder = async (order: SalesOrder) => {
    const farmCode = order.suggested_farm_code;
    const barnCode = order.suggested_barn_code;
    if (!farmCode || !barnCode) {
      openCompleteOrEditModal(
        order,
        'Completa primero la granja y el galpón antes de programar este pedido.'
      );
      return;
    }

    setBusyOrderId(order.id);
    try {
      await apiClient<SalesOrder>(`/comercial/orders/${order.id}/dar-ok`, {
        method: 'POST',
        body: JSON.stringify({
          farm_code: farmCode,
          barn_code: barnCode,
          allocated_quantity: order.requested_quantity,
          density_birds_per_cage: order.density_birds_per_cage || DEFAULT_DENSITY,
          observation: `Programado desde Pedidos en ${farmCode} - ${barnCode} (${order.requested_quantity.toLocaleString()} aves).`,
        }),
      });
      onShowToast(
        `Pedido ${order.order_number} programado en ${farmCode} · ${barnCode}. Ya pasó a Programación de saca.`
      );
      await onOrdersSynced();
    } catch (err) {
      // Si el saldo es insuficiente o requiere fraccionamiento, abrimos el modal de aprobación completo
      onShowToast(
        err instanceof Error
          ? `${err.message} Revisa el detalle en el modal de programación.`
          : 'Abre el modal de programación para ajustar la reserva.'
      );
      onApproveOrder(order);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleGenerateAris = async (order: SalesOrder) => {
    setBusyOrderId(order.id);
    try {
      const updated = await apiClient<SalesOrder>(
        `/comercial/orders/${order.id}/generar-codigo-aris`,
        { method: 'POST' }
      );
      onShowToast(
        `Código ARIS ${updated.codigo_aris || ''} asignado al pedido ${order.order_number}.`
      );
      await onOrdersSynced();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Error al generar el código ARIS.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (order: SalesOrder) => {
    const ok = window.confirm(
      `¿Seguro que deseas cancelar el pedido ${order.order_number} de ${order.client_name}?`
    );
    if (!ok) return;
    setBusyOrderId(order.id);
    try {
      await apiClient(`/comercial/orders/${order.id}/cancel`, { method: 'POST' });
      onShowToast(`Pedido ${order.order_number} cancelado.`);
      await onOrdersSynced();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'No se pudo cancelar el pedido.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const isEditingPreprogramado =
    editingOrder !== null &&
    (editingOrder.status === 'REGISTRADO' || editingOrder.status === 'CON_OBSERVACION');

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
            Pedidos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bandeja de pedidos generados por vendedores: completa granja y galpón y prográmalos para pasarlos a Programación de saca.
          </p>
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-10 gap-2.5 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Buscar
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cliente, ARIS, granja o placa..."
                className="pl-8 h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Atención desde
            </label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Hasta
            </label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Cliente
            </label>
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Todos</option>
              {filterOptions.clients.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Estado
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Todos</option>
              <option value="PREPROGRAMACION">Preprogramado</option>
              <option value="PROGRAMADO">Programado</option>
              <option value="PROGRAMADO_CON_CAMION">Programado con camión</option>
              <option value="CONFIRMADO">Confirmado</option>
              <option value="DESPACHADO">Despachado</option>
              <option value="TERMINADO">Terminado</option>
              <option value="CANCELADO">Cancelado</option>
              <option value="CON_OBSERVACION">Con observación</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Zona
            </label>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Todos</option>
              {filterOptions.zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Vendedor
            </label>
            <select
              value={sellerFilter}
              onChange={(e) => setSellerFilter(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Todos</option>
              {filterOptions.sellers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Transporte
            </label>
            <select
              value={transportFilter}
              onChange={(e) => setTransportFilter(e.target.value)}
              className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Todos</option>
              <option value="WITH">Con camión</option>
              <option value="WITHOUT">Sin camión</option>
            </select>
          </div>

          <div className="flex items-end gap-1.5">
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                ARIS
              </label>
              <select
                value={arisFilter}
                onChange={(e) => setArisFilter(e.target.value)}
                className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
              >
                <option value="ALL">Todos</option>
                <option value="WITH">Con ARIS</option>
                <option value="WITHOUT">Sin ARIS</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleClearFilters}
              className="h-9 px-2 text-xs font-semibold text-slate-500 hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-400 shrink-0"
            >
              Limpiar
            </button>
          </div>
        </div>
      </div>

      {/* Tabla principal */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {filteredOrders.length} {filteredOrders.length === 1 ? 'pedido' : 'pedidos'}
          </span>
          <span className="font-semibold">
            {activeCount} {activeCount === 1 ? 'activo' : 'activos'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 px-4">Cliente / zona</th>
                <th className="py-3 px-3.5">Fecha solicitada</th>
                <th className="py-3 px-3.5">Detalle solicitado</th>
                <th className="py-3 px-3.5">Granja / galpón</th>
                <th className="py-3 px-3.5">Estado / ARIS</th>
                <th className="py-3 px-3.5">Camión / placa</th>
                <th className="py-3 px-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    No hay pedidos de vendedores que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const lines = getOrderLines(order);
                  const eco = deriveEstadoComercial(order);
                  const meta = ESTADO_COMERCIAL_META[eco];
                  const isObs = order.status === 'CON_OBSERVACION';
                  const isCanceled = order.status === 'CANCELADO';
                  const isFinished = eco === 'TERMINADO';
                  const isDispatched = eco === 'DESPACHADO';
                  const isPreprogramado = eco === 'PREPROGRAMACION' || isObs;

                  const farmCode = order.assigned_farm_code || order.suggested_farm_code;
                  const barnCode = order.assigned_barn_code || order.suggested_barn_code;
                  const hasFarmAndBarn = Boolean(farmCode && barnCode);

                  const canEdit = !isCanceled && !isFinished;
                  const canCancel = !isCanceled && !isFinished && !isDispatched;
                  const canAris =
                    !isCanceled &&
                    !isFinished &&
                    Boolean(order.transport_assigned) &&
                    !order.codigo_aris;

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      {/* Cliente / zona */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{order.client_name}</span>
                          <span className="text-[10px] font-mono text-slate-400 font-normal">
                            {order.order_number}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          Zona {order.zone_code}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {order.seller_full_name || order.seller_username || 'Sin vendedor'}
                        </div>
                        <div className="text-[10.5px] text-slate-400 mt-0.5">
                          Fecha de creación: {formatCreatedAt(order.created_at)}
                        </div>
                      </td>

                      {/* Fecha solicitada */}
                      <td className="py-3.5 px-3.5 align-top whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                        {formatDateShort(order.target_delivery_date)}
                      </td>

                      {/* Detalle solicitado */}
                      <td className="py-3.5 px-3.5 align-top">
                        <div className="space-y-1">
                          {lines.map((line, idx) => {
                            const cages =
                              line.cages ??
                              computeCages(line.requested_quantity, line.density_birds_per_cage);
                            return (
                              <div
                                key={line.id || idx}
                                className="text-[11.5px] text-slate-700 dark:text-slate-200"
                              >
                                {lines.length > 1 && (
                                  <span className="font-bold text-slate-500 mr-1">
                                    L{idx + 1}:
                                  </span>
                                )}
                                <span className="font-semibold">
                                  {line.requested_quantity.toLocaleString()} {line.sex_preference}
                                </span>{' '}
                                &middot; {Number(line.min_weight_kg).toFixed(1)}–
                                {Number(line.max_weight_kg).toFixed(1)} kg &middot;{' '}
                                {line.density_birds_per_cage}/jaba &middot; {cages} jabas
                                {line.assigned_farm_code && line.assigned_barn_code && (
                                  <span className="inline-flex items-center ml-1 px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 font-bold">
                                    🏢 {line.assigned_farm_code} - {line.assigned_barn_code}
                                  </span>
                                )}
                                {typeof line.reserved_quantity === 'number' && line.reserved_quantity > 0 && (
                                  <span className="inline-flex items-center ml-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/80 font-bold">
                                    Reserva: {line.reserved_quantity.toLocaleString()}
                                  </span>
                                )}
                                {line.notes && (
                                  <span className="inline-flex items-center ml-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900/40 font-medium">
                                    📝 {line.notes}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                          {lines.length > 1 && (
                            <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 pt-0.5">
                              Total: {order.requested_quantity.toLocaleString()} pollos &middot;{' '}
                              {order.estimated_cages ??
                                lines.reduce(
                                  (acc, l) =>
                                    acc +
                                    (l.cages ??
                                      computeCages(l.requested_quantity, l.density_birds_per_cage)),
                                  0
                                )}{' '}
                              jabas
                            </div>
                          )}
                          {order.notes && (
                            <div className="mt-1 px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-[11px] text-amber-900 dark:text-amber-200 font-medium flex items-start gap-1">
                              <span className="font-bold shrink-0">Obs:</span>
                              <span className="italic">{order.notes}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Granja / galpón */}
                      <td className="py-3.5 px-3.5 align-top whitespace-nowrap">
                        {hasFarmAndBarn ? (
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {farmCode} &middot; {barnCode}
                            </div>
                            <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-semibold">
                              {order.assigned_farm_code ? 'Reservado' : 'Listo para programar'}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold">
                            Pendiente de completar
                          </span>
                        )}
                      </td>

                      {/* Estado / ARIS */}
                      <td className="py-3.5 px-3.5 align-top whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                              isObs
                                ? 'bg-rose-100 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                                : `${meta.bgColor} ${meta.borderColor} ${meta.color}`
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isObs ? 'bg-rose-500' : meta.dotColor
                              }`}
                            />
                            {isObs ? 'Con observación' : meta.label}
                          </span>
                          {order.codigo_aris && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-100 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 text-[10.5px] font-bold font-mono">
                              <Sparkles className="w-3 h-3" />
                              ARIS: {order.codigo_aris}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Camión / placa */}
                      <td className="py-3.5 px-3.5 align-top whitespace-nowrap">
                        {order.transport_assigned && order.transport_plate ? (
                          <div className="text-slate-800 dark:text-slate-200">
                            <span className="font-bold font-mono">{order.transport_plate}</span>{' '}
                            <span className="text-slate-500">
                              &middot;{' '}
                              {(
                                order.allocated_quantity || order.requested_quantity
                              ).toLocaleString()}{' '}
                              aves
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Sin camión asignado</span>
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isCanceled && isPreprogramado && canEdit && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === order.id}
                              onClick={() => openCompleteOrEditModal(order)}
                              className="h-7 px-2.5 text-[11px] font-bold bg-white dark:bg-slate-800 border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:text-violet-300"
                            >
                              Completar pedido
                            </Button>
                          )}
                          {!isCanceled && isPreprogramado && hasFarmAndBarn && (
                            <Button
                              size="sm"
                              disabled={busyOrderId === order.id}
                              onClick={() => handleProgramOrder(order)}
                              className="h-7 px-2.5 text-[11px] font-bold bg-violet-600 hover:bg-violet-700 text-white"
                            >
                              {busyOrderId === order.id ? 'Programando...' : 'Programar'}
                            </Button>
                          )}
                          {!isPreprogramado && canEdit && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === order.id}
                              onClick={() => openCompleteOrEditModal(order)}
                              className="h-7 px-2.5 text-[11px] font-bold bg-white dark:bg-slate-800"
                            >
                              Editar
                            </Button>
                          )}
                          {!isCanceled && isPreprogramado && onObserveOrder && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === order.id}
                              onClick={() => onObserveOrder(order)}
                              className="h-7 px-2.5 text-[11px] font-bold bg-white dark:bg-slate-800"
                            >
                              Observar
                            </Button>
                          )}
                          {canAris && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === order.id}
                              onClick={() => handleGenerateAris(order)}
                              className="h-7 px-2.5 text-[11px] font-bold bg-white dark:bg-slate-800"
                            >
                              {busyOrderId === order.id ? 'Generando...' : 'Ingresar pedido ARIS'}
                            </Button>
                          )}
                          {canCancel && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === order.id}
                              onClick={() => handleCancelOrder(order)}
                              className="h-7 px-2.5 text-[11px] font-bold bg-white dark:bg-slate-800"
                            >
                              Cancelar pedido
                            </Button>
                          )}
                          {!canEdit && !canCancel && !canAris && (
                            <span className="text-slate-400">—</span>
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

      {/* Modal: Completar / Editar pedido (multilínea + granja/galpón) */}
      <Modal
        isOpen={!!editingOrder}
        onClose={() => !savingOrder && setEditingOrder(null)}
        title={isEditingPreprogramado ? 'Completar pedido' : 'Editar pedido'}
        description="COMERCIAL · PEDIDOS — Asigna granja, galpón y revisa las líneas antes de programar."
        maxWidth="3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitModal(false);
          }}
          className="space-y-4"
        >
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* Fila de Contexto y Cabecera del Pedido (Elegante y Compacta) */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 flex-1">
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Pedido / Cliente
                </span>
                <div className="font-extrabold text-slate-900 dark:text-slate-100 truncate block mt-0.5" title={formClientName}>
                  <span>{formClientName}</span>
                </div>
                <div className="text-[10.5px] font-mono text-slate-500">
                  {editingOrder?.order_number} &bull; Zona {formZoneCode}
                </div>
              </div>

              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Vendedor
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200 block mt-0.5 truncate">
                  {formSellerName}
                </span>
                <span className="text-[10px] text-slate-400">
                  Creado: {formatCreatedAt(editingOrder?.created_at)}
                </span>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Fecha solicitada *
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <Input
                    type="date"
                    value={formTargetDate}
                    onChange={(e) => setFormTargetDate(e.target.value)}
                    className="h-8 text-xs font-semibold bg-white dark:bg-slate-900"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Observaciones generales
                </label>
                <Input
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Nota general del pedido..."
                  className="h-8 text-xs bg-white dark:bg-slate-900"
                />
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSaldosTargetLineIdx(null);
                setSaldosModalOpen(true);
              }}
              className="h-8 px-3.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 shrink-0 self-start md:self-center cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Ver tabla de saldos general</span>
            </Button>
          </div>

          {/* Líneas del pedido con galpón individual, cálculo jabas × densidad y reserva */}
          <div className="space-y-4 max-h-[52vh] overflow-y-auto pr-1">
            {formLines.map((line, idx) => {
              const lineFarm = line.farmCode || formFarmCode;
              const lineBarn = line.barnCode || formBarnCode;
              const lineBarnItem = operationalItems.find(
                (p) => p.farm_code === lineFarm && p.barn_code === lineBarn
              );
              const lineBarnChoices = operationalItems
                .filter((p) => p.farm_code === lineFarm)
                .sort((a, b) => (a.barn_code || '').localeCompare(b.barn_code || ''));

              const lineBirds =
                parseInt(line.birdsStr, 10) ||
                (parseInt(line.cagesStr, 10) || 0) *
                  (parseInt(line.densityStr, 10) || getMinDensityForSex(line.sexPreference));
              const resVal = parseInt(line.reservedStr, 10);
              const safeReserved = Number.isFinite(resVal) && resVal >= 0 ? resVal : lineBirds;

              const breakdown = lineBarnItem
                ? getBarnSexBreakdown(lineBarnItem)
                : { maleCount: 0, femaleCount: 0 };
              let remainingMale = breakdown.maleCount;
              let remainingFemale = breakdown.femaleCount;
              let maleDeduction = 0;
              let femaleDeduction = 0;

              if (lineBarnItem?.sex === 'MIXTO') {
                if (line.sexPreference === 'MACHO') {
                  remainingMale = Math.max(0, breakdown.maleCount - lineBirds);
                  maleDeduction = lineBirds;
                } else if (line.sexPreference === 'HEMBRA') {
                  remainingFemale = Math.max(0, breakdown.femaleCount - lineBirds);
                  femaleDeduction = lineBirds;
                } else {
                  maleDeduction = Math.floor(lineBirds / 2);
                  femaleDeduction = Math.ceil(lineBirds / 2);
                  remainingMale = Math.max(0, breakdown.maleCount - maleDeduction);
                  remainingFemale = Math.max(0, breakdown.femaleCount - femaleDeduction);
                }
              }

              const sexMismatch =
                lineBarnItem &&
                lineBarnItem.sex !== 'MIXTO' &&
                line.sexPreference !== 'MIXTO' &&
                lineBarnItem.sex !== line.sexPreference;

              return (
                <div
                  key={line.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-3.5 shadow-xs"
                >
                  {/* Fila 1: Encabezado de la línea con Asignación de Granja / Galpón y Sexo */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-3 py-1 rounded-xl bg-violet-600 text-white text-xs font-black shadow-xs">
                        Línea {idx + 1}
                      </span>

                      {/* Selector de Sexo */}
                      <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-[10.5px] font-bold text-slate-500 uppercase">Sexo:</span>
                        <select
                          value={line.sexPreference}
                          onChange={(e) => updateLine(idx, 'sexPreference', e.target.value)}
                          className={`text-xs font-black rounded-lg px-1.5 py-0.5 border-0 bg-transparent focus:ring-0 cursor-pointer ${
                            line.sexPreference === 'MACHO'
                              ? 'text-blue-700 dark:text-blue-300'
                              : line.sexPreference === 'HEMBRA'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-purple-700 dark:text-purple-300'
                          }`}
                        >
                          <option value="MACHO">MACHO</option>
                          <option value="HEMBRA">HEMBRA</option>
                          <option value="MIXTO">MIXTO</option>
                        </select>
                      </div>

                      {/* Selector de Granja de la línea */}
                      <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                        <span className="text-[10.5px] font-bold text-slate-500 uppercase">Granja:</span>
                        <select
                          value={lineFarm}
                          onChange={(e) => updateLine(idx, 'farmCode', e.target.value)}
                          className="text-xs font-bold bg-transparent border-0 focus:ring-0 text-slate-800 dark:text-slate-100 cursor-pointer max-w-[150px]"
                        >
                          <option value="">Seleccionar granja...</option>
                          {farmChoices.map((f) => (
                            <option key={f.code} value={f.code}>
                              {f.code} — {f.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Selector de Galpón de la línea */}
                      <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                        <span className="text-[10.5px] font-bold text-slate-500 uppercase">Galpón:</span>
                        <select
                          value={lineBarn}
                          onChange={(e) => updateLine(idx, 'barnCode', e.target.value)}
                          disabled={!lineFarm}
                          className="text-xs font-mono font-bold bg-transparent border-0 focus:ring-0 text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-50"
                        >
                          <option value="">Seleccionar galpón...</option>
                          {lineBarnChoices.map((b) => (
                            <option key={b.barn_id} value={b.barn_code}>
                              {b.barn_code} ({(b.barn_balance_available || 0).toLocaleString()} disp.)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleOpenSaldosForLine(idx)}
                        className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 cursor-pointer"
                        title="Abrir tabla de saldos y disponibilidad en vivo para asignar a esta línea"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>🏢 Asignar Galpón</span>
                      </Button>

                      {formLines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          className="text-xs font-bold text-rose-600 hover:text-rose-700 dark:text-rose-400 px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          Quitar línea
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fila 2: Cálculos y Cantidades (4 columnas amplias y cómodas) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {/* 1. Nro. de jabas */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Nro. de jabas *
                      </label>
                      <Input
                        type="number"
                        min={1}
                        value={line.cagesStr}
                        onChange={(e) => updateLine(idx, 'cagesStr', e.target.value)}
                        placeholder="38"
                        className="h-10 text-xs font-semibold bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                        required
                      />
                    </div>

                    {/* 2. Densidad (aves/jaba) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Densidad *
                        </label>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          Mín: {line.sexPreference === 'HEMBRA' ? MIN_DENSITY_HEMBRA : MIN_DENSITY_MACHO} aves/jaba
                        </span>
                      </div>
                      <Input
                        type="number"
                        min={line.sexPreference === 'HEMBRA' ? MIN_DENSITY_HEMBRA : MIN_DENSITY_MACHO}
                        max={MAX_DENSITY}
                        value={line.densityStr}
                        onChange={(e) => updateLine(idx, 'densityStr', e.target.value)}
                        placeholder={line.sexPreference === 'HEMBRA' ? '10' : '8'}
                        className="h-10 text-xs font-semibold bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                        required
                      />
                    </div>

                    {/* 3. Nro. de pollos (Calculado Automáticamente) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Nro. de pollos
                        </label>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                          (Calculado: jabas &times; dens.)
                        </span>
                      </div>
                      <div className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between font-mono font-extrabold text-slate-900 dark:text-white text-sm">
                        <span>{lineBirds.toLocaleString()}</span>
                        <span className="text-[11px] font-sans font-semibold text-slate-400">aves</span>
                      </div>
                    </div>

                    {/* 4. Reserva (aves) para Pecuaria */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          Reserva (aves) *
                        </label>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                          (Para Pecuaria)
                        </span>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        value={line.reservedStr}
                        onChange={(e) => updateLine(idx, 'reservedStr', e.target.value)}
                        placeholder={line.birdsStr || '0'}
                        title="Cantidad que entrará en reserva formal para que Pecuaria comience a preparar las aves de este galpón"
                        className="h-10 text-xs bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100 font-extrabold focus:border-amber-500 focus:ring-amber-500"
                        required
                      />
                    </div>
                  </div>

                  {/* Fila 3: Rango de peso y Observaciones de la línea */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Peso mínimo (kg)
                      </label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0.5"
                        value={line.minWeightStr}
                        onChange={(e) => updateLine(idx, 'minWeightStr', e.target.value)}
                        placeholder="2.20"
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Peso máximo (kg)
                      </label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0.5"
                        value={line.maxWeightStr}
                        onChange={(e) => updateLine(idx, 'maxWeightStr', e.target.value)}
                        placeholder="2.50"
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Observaciones de la línea
                      </label>
                      <Input
                        value={line.notes}
                        onChange={(e) => updateLine(idx, 'notes', e.target.value)}
                        placeholder="Opcional..."
                        className="h-8 text-xs bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  {/* Fila 4: Tarjeta en Vivo del Galpón asignado a ESTA línea (Manejo MIXTO con M: y H:) */}
                  {lineBarnItem && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900 dark:text-slate-100">
                            Granja [{lineBarnItem.farm_code}] {lineBarnItem.farm_name}
                          </span>
                          <span className="text-slate-400">&bull;</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-black">
                            Galpón {lineBarnItem.barn_code}
                          </span>
                          <span className="text-[10.5px] text-slate-400 font-semibold">
                            ({lineBarnItem.farm_zone})
                          </span>

                          {/* Sexo del galpón con badges M: y H: */}
                          {lineBarnItem.sex === 'MIXTO' ? (
                            <div className="flex items-center gap-1.5 ml-1">
                              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300">
                                MIXTO
                              </span>

                              {/* Badge M: */}
                              <div
                                className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 ${
                                  line.sexPreference === 'MACHO'
                                    ? 'bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700 ring-1 ring-blue-300/50'
                                    : 'bg-blue-50/50 text-blue-600 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800'
                                }`}
                              >
                                <span className="font-black text-blue-700 dark:text-blue-300">M:</span>
                                <span>{breakdown.maleCount.toLocaleString()}</span>
                                {line.sexPreference === 'MACHO' && lineBirds > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-blue-700 dark:text-blue-300">
                                    <span className="text-blue-400 font-normal">&rarr;</span>
                                    <span className="font-black underline">{remainingMale.toLocaleString()}</span>
                                    <span className="text-[9.5px] font-semibold text-blue-500">(-{maleDeduction.toLocaleString()})</span>
                                  </span>
                                )}
                              </div>

                              {/* Badge H: */}
                              <div
                                className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 ${
                                  line.sexPreference === 'HEMBRA'
                                    ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700 ring-1 ring-rose-300/50'
                                    : 'bg-rose-50/50 text-rose-600 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800'
                                }`}
                              >
                                <span className="font-black text-rose-700 dark:text-rose-300">H:</span>
                                <span>{breakdown.femaleCount.toLocaleString()}</span>
                                {line.sexPreference === 'HEMBRA' && lineBirds > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-rose-700 dark:text-rose-300">
                                    <span className="text-rose-400 font-normal">&rarr;</span>
                                    <span className="font-black underline">{remainingFemale.toLocaleString()}</span>
                                    <span className="text-[9.5px] font-semibold text-rose-500">(-{femaleDeduction.toLocaleString()})</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                lineBarnItem.sex === 'MACHO'
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                              }`}
                            >
                              {lineBarnItem.sex} ({(lineBarnItem.barn_balance_available || 0).toLocaleString()} aves)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                            Peso prom: <strong>{lineBarnItem.average_weight_kg ? `${lineBarnItem.average_weight_kg.toFixed(2)} kg` : '-'}</strong> &bull; Edad: <strong>{lineBarnItem.bird_age_days}d</strong>
                          </span>
                        </div>
                      </div>

                      {/* Notificación a Pecuaria y Alertas */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-lg border border-amber-200/80 dark:border-amber-900/40">
                            <span>📌 Pecuaria:</span>
                            <span>{safeReserved.toLocaleString()} aves entrarán en reserva de saca para este galpón</span>
                          </span>

                          {sexMismatch && (
                            <span className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-md border border-rose-200/80">
                              <AlertTriangle className="w-3 h-3" />
                              Galpón {lineBarnItem.sex} vs Línea {line.sexPreference}
                            </span>
                          )}
                        </div>

                        <div className="text-slate-600 dark:text-slate-300 font-semibold">
                          Saldo restante en galpón:{' '}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {Math.max(0, (lineBarnItem.barn_balance_available || 0) - lineBirds).toLocaleString()} aves
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer del modal */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addLine}
                className="text-xs font-bold"
              >
                Agregar línea
              </Button>
              <span className="text-xs text-slate-600 dark:text-slate-300 font-bold">
                Total: {modalTotals.birds.toLocaleString()} pollos &middot; {modalTotals.cages} jabas &middot;{' '}
                <span className="text-amber-700 dark:text-amber-400 underline">
                  {modalTotals.reserved.toLocaleString()} en reserva
                </span>
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="submit"
                variant={isEditingPreprogramado ? 'outline' : 'primary'}
                disabled={savingOrder}
                className={
                  isEditingPreprogramado
                    ? 'text-xs font-bold'
                    : 'bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold px-5'
                }
              >
                {savingOrder ? 'Guardando...' : isEditingPreprogramado ? 'Guardar datos' : 'Guardar pedido'}
              </Button>
              {isEditingPreprogramado && (
                <Button
                  type="button"
                  disabled={savingOrder}
                  onClick={() => submitModal(true)}
                  className="bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold px-5"
                >
                  {savingOrder ? 'Procesando...' : 'Completar y Programar'}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={savingOrder}
                onClick={() => setEditingOrder(null)}
                className="text-xs font-bold"
              >
                Cancelar
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: Saldos en Vivo de Granjas y Galpones */}
      <Modal
        isOpen={saldosModalOpen}
        onClose={() => setSaldosModalOpen(false)}
        title="Disponibilidad y Saldos de Granjas y Galpones"
        description="Consulta en tiempo real las aves disponibles, peso, edad y sexo por galpón. Selecciona uno para asignarlo directamente al pedido."
        maxWidth="2xl"
      >
        <div className="space-y-4">
          {/* Resumen del pedido o línea para contexto */}
          {saldosTargetLineIdx !== null && formLines[saldosTargetLineIdx] ? (
            <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/40 rounded-xl border border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-700 text-white font-black text-[11px]">
                  Asignando Galpón para Línea {saldosTargetLineIdx + 1}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Requerimiento:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {(
                      parseInt(formLines[saldosTargetLineIdx]?.birdsStr || '0', 10) ||
                      (parseInt(formLines[saldosTargetLineIdx]?.cagesStr || '0', 10) *
                        (parseInt(formLines[saldosTargetLineIdx]?.densityStr || '8', 10) || 8))
                    ).toLocaleString()}{' '}
                    aves {formLines[saldosTargetLineIdx]?.sexPreference}
                  </strong>{' '}
                  ({formLines[saldosTargetLineIdx]?.cagesStr || 0} jabas &times;{' '}
                  {formLines[saldosTargetLineIdx]?.densityStr || 8}/jaba)
                </span>
                <span className="text-[11px] text-amber-800 dark:text-amber-300 font-bold bg-amber-100/70 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                  Reserva: {(parseInt(formLines[saldosTargetLineIdx]?.reservedStr || '0', 10) || 0).toLocaleString()} aves
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSaldosTargetLineIdx(null)}
                className="text-[11px] font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 underline cursor-pointer"
              >
                Ver para todo el pedido
              </button>
            </div>
          ) : (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  <strong>Cliente:</strong> {formClientName || 'Cliente'}
                </span>
                <span>&bull;</span>
                <span>
                  <strong>Zona del pedido:</strong>{' '}
                  <span className="font-bold text-violet-700 dark:text-violet-400">
                    {formZoneCode}
                  </span>
                </span>
                <span>&bull;</span>
                <span>
                  <strong>Requerimiento total:</strong>{' '}
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                    {totalFormBirds.toLocaleString()} aves
                  </span>
                </span>
              </div>
              {formFarmCode && formBarnCode && (
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Asignado pedido:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formFarmCode} - {formBarnCode}
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* Barra de Filtros */}
          <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {/* Buscador */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Buscar granja o galpón..."
                  value={saldoSearch}
                  onChange={(e) => setSaldoSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>

              {/* Filtro Zona */}
              <div>
                <select
                  value={saldoZoneFilter}
                  onChange={(e) => setSaldoZoneFilter(e.target.value)}
                  className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Todas las zonas</option>
                  {saldoZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filtro Granja */}
              <div>
                <select
                  value={saldoFarmFilter}
                  onChange={(e) => setSaldoFarmFilter(e.target.value)}
                  className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Todas las granjas</option>
                  {farmChoices.map((f) => (
                    <option key={f.code} value={f.code}>
                      {f.code} — {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filtro Sexo */}
              <div>
                <select
                  value={saldoSexFilter}
                  onChange={(e) => setSaldoSexFilter(e.target.value)}
                  className="w-full h-8 px-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Todos los sexos</option>
                  <option value="MACHO">MACHO</option>
                  <option value="HEMBRA">HEMBRA</option>
                  <option value="MIXTO">MIXTO</option>
                </select>
              </div>
            </div>

            {/* Checkbox y Acciones Rápidas */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
                <input
                  type="checkbox"
                  checked={saldoOnlyAvailable}
                  onChange={(e) => setSaldoOnlyAvailable(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Solo con saldo disponible (&gt; 0 aves)</span>
              </label>

              <div className="flex items-center gap-2">
                {formZoneCode && (
                  <button
                    type="button"
                    onClick={() => {
                      const matched = saldoZones.find((z) =>
                        z.toUpperCase().includes(formZoneCode.toUpperCase())
                      );
                      if (matched) setSaldoZoneFilter(matched);
                    }}
                    className="text-[11px] font-bold text-violet-700 hover:text-violet-800 dark:text-violet-300 dark:hover:text-violet-200 underline cursor-pointer"
                  >
                    Filtrar por zona del pedido ({formZoneCode})
                  </button>
                )}
                {(saldoSearch || saldoZoneFilter !== 'ALL' || saldoFarmFilter !== 'ALL' || saldoSexFilter !== 'ALL' || !saldoOnlyAvailable) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSaldoSearch('');
                      setSaldoZoneFilter('ALL');
                      setSaldoFarmFilter('ALL');
                      setSaldoSexFilter('ALL');
                      setSaldoOnlyAvailable(true);
                    }}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Tabla de Resultados */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            <div className="max-h-[50vh] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold sticky top-0 z-10 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Granja</th>
                    <th className="py-2.5 px-3">Galpón</th>
                    <th className="py-2.5 px-3 text-right">Saldo Disp.</th>
                    <th className="py-2.5 px-3 text-center">Sexo</th>
                    <th className="py-2.5 px-3 text-right">Peso prom.</th>
                    <th className="py-2.5 px-3 text-right">Edad</th>
                    <th className="py-2.5 px-3">Cobertura Pedido</th>
                    <th className="py-2.5 px-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {filteredSaldos.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                        No se encontraron granjas o galpones con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    filteredSaldos.map((item) => {
                      const targetLine =
                        saldosTargetLineIdx !== null ? formLines[saldosTargetLineIdx] : null;
                      const isCurrent = targetLine
                        ? item.farm_code === targetLine.farmCode &&
                          item.barn_code === targetLine.barnCode
                        : item.farm_code === formFarmCode && item.barn_code === formBarnCode;

                      const targetBirds = targetLine
                        ? parseInt(targetLine.birdsStr, 10) ||
                          (parseInt(targetLine.cagesStr, 10) || 0) *
                            (parseInt(targetLine.densityStr, 10) || 8)
                        : totalFormBirds;
                      const targetSex = targetLine?.sexPreference || 'MACHO';

                      const breakdown = getBarnSexBreakdown(item);

                      let covers = false;
                      let diff = 0;
                      let statusText = '';
                      let isSexMismatch = false;

                      if (targetLine) {
                        if (item.sex === 'MIXTO') {
                          if (targetSex === 'MACHO') {
                            covers = breakdown.maleCount >= targetBirds;
                            diff = breakdown.maleCount - targetBirds;
                            statusText = covers
                              ? `Cubre M (+${diff.toLocaleString()})`
                              : `Faltan ${Math.abs(diff).toLocaleString()} M`;
                          } else if (targetSex === 'HEMBRA') {
                            covers = breakdown.femaleCount >= targetBirds;
                            diff = breakdown.femaleCount - targetBirds;
                            statusText = covers
                              ? `Cubre H (+${diff.toLocaleString()})`
                              : `Faltan ${Math.abs(diff).toLocaleString()} H`;
                          } else {
                            covers = (item.barn_balance_available || 0) >= targetBirds;
                            diff = (item.barn_balance_available || 0) - targetBirds;
                            statusText = covers
                              ? `Cubre (+${diff.toLocaleString()})`
                              : `Faltan ${Math.abs(diff).toLocaleString()}`;
                          }
                        } else if (item.sex === targetSex || targetSex === 'MIXTO') {
                          covers = (item.barn_balance_available || 0) >= targetBirds;
                          diff = (item.barn_balance_available || 0) - targetBirds;
                          statusText = covers
                            ? `Cubre (+${diff.toLocaleString()})`
                            : `Faltan ${Math.abs(diff).toLocaleString()}`;
                        } else {
                          covers = false;
                          isSexMismatch = true;
                          statusText = `Distinto (${item.sex} ≠ ${targetSex})`;
                        }
                      } else {
                        covers = (item.barn_balance_available || 0) >= targetBirds;
                        diff = (item.barn_balance_available || 0) - targetBirds;
                        statusText = covers
                          ? `Cubre (+${diff.toLocaleString()})`
                          : `Faltan ${Math.abs(diff).toLocaleString()}`;
                      }

                      return (
                        <tr
                          key={`${item.farm_code}-${item.barn_code}`}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                            isCurrent
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-semibold'
                              : ''
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {item.farm_code}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {item.farm_name} &bull; {item.farm_zone}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                              {item.barn_code}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400 font-mono">
                              {(item.barn_balance_available || 0).toLocaleString()}
                            </span>
                            <div className="text-[10px] text-slate-400">
                              Físico: {(item.physical_count || 0).toLocaleString()}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {item.sex === 'MIXTO' ? (
                              <div className="inline-flex flex-col items-center gap-1">
                                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300">
                                  MIXTO
                                </span>
                                <div className="flex items-center gap-1 text-[10px]">
                                  <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-bold">
                                    M: {breakdown.maleCount.toLocaleString()}
                                  </span>
                                  <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold">
                                    H: {breakdown.femaleCount.toLocaleString()}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.sex === 'MACHO'
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                }`}
                              >
                                {item.sex}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-medium">
                            {item.average_weight_kg ? `${item.average_weight_kg.toFixed(2)} kg` : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-medium">
                            {item.bird_age_days} d
                          </td>
                          <td className="py-2.5 px-3">
                            {targetBirds > 0 ? (
                              covers ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {statusText}
                                </span>
                              ) : isSexMismatch ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                  <AlertTriangle className="w-3 h-3 text-amber-500" />
                                  {statusText}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                  <AlertTriangle className="w-3 h-3" />
                                  {statusText}
                                </span>
                              )
                            ) : (
                              <span className="text-[11px] text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {isCurrent ? (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 font-extrabold text-[11px] inline-flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                Asignado
                              </span>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleSelectBarnFromSaldos(item)}
                                className="h-7 px-2.5 text-[11px] font-bold bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg whitespace-nowrap shadow-xs cursor-pointer"
                              >
                                {saldosTargetLineIdx !== null
                                  ? `Asignar a L${saldosTargetLineIdx + 1}`
                                  : 'Asignar'}
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Mostrando {filteredSaldos.length} galpones</span>
              <span>Haz clic en &quot;Asignar&quot; para vincularlo inmediatamente al pedido</span>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSaldosModalOpen(false)}
              className="text-xs font-bold"
            >
              Cerrar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
