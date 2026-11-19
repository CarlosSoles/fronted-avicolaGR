// ==============================================================================
// MODAL: REGISTRAR NUEVO PEDIDO COMERCIAL
// Archivo: fronted/src/modules/comercial/components/NewOrderModal.tsx
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  PlusCircle,
  CheckCircle,
  CheckCircle2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Client,
  SalesOrder,
  OrderCreatePayload,
  SexPreference,
  ZoneCageDensity,
  resolveZoneDensity,
  computeCages,
  clampDensity,
  MIN_DENSITY,
  MIN_DENSITY_MACHO,
  MIN_DENSITY_HEMBRA,
  MAX_DENSITY,
  getMinDensityForSex,
} from '@/types/comercial';
import { apiClient } from '@/lib/api';
import { sanitizePeruCoordinates } from '@/modules/gerencia/components/gps/gpsRoutesData';
import {
  OrderLineDraft,
  createOrderLine,
  updateOrderLineState,
  summarizeOrderLines,
} from '../utils/orderCalculations';

interface NewOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  zoneDensities: ZoneCageDensity[];
  onOrderCreated: (order: SalesOrder) => void;
  onOpenNewClient: () => void;
  newlyCreatedClient?: Client | null;
  sellerFullName?: string;
  showToast: (msg: string) => void;
}

export const NewOrderModal: React.FC<NewOrderModalProps> = ({
  isOpen,
  onClose,
  clients,
  zoneDensities,
  onOrderCreated,
  onOpenNewClient,
  newlyCreatedClient,
  sellerFullName,
  showToast,
}) => {
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [clientName, setClientName] = useState<string>('');
  const [clientTaxId, setClientTaxId] = useState<string>('');
  const [zoneCode, setZoneCode] = useState<string>('METROPOLITANA');
  const [targetDeliveryDate, setTargetDeliveryDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [deliveryLat, setDeliveryLat] = useState<string>('');
  const [deliveryLng, setDeliveryLng] = useState<string>('');

  const [orderLines, setOrderLines] = useState<OrderLineDraft[]>(() => [createOrderLine('MACHO')]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Auto-seleccionar cliente recién registrado desde el modal de creación rápida
  useEffect(() => {
    if (newlyCreatedClient && isOpen) {
      applyClientData(newlyCreatedClient);
    }
  }, [newlyCreatedClient, isOpen]);

  // Restablecer o inicializar al abrir
  useEffect(() => {
    if (isOpen) {
      setTargetDeliveryDate(new Date().toISOString().split('T')[0]);
      setFormError(null);
    }
  }, [isOpen]);

  const applyClientData = (c: Client) => {
    setSelectedClientId(c.id);
    setClientName(c.business_name);
    setClientTaxId(c.tax_id);
    setZoneCode(c.zone_code || 'METROPOLITANA');
    setDeliveryAddress(c.address || '');
    const sanitized = sanitizePeruCoordinates(c.latitude, c.longitude);
    if (sanitized) {
      setDeliveryLat(String(sanitized.lat));
      setDeliveryLng(String(sanitized.lng));
    } else {
      setDeliveryLat(c.latitude != null ? String(c.latitude) : '');
      setDeliveryLng(c.longitude != null ? String(c.longitude) : '');
    }
  };

  const handleSelectClient = (clientId: string) => {
    if (!clientId) {
      setSelectedClientId('');
      setClientName('');
      setClientTaxId('');
      setDeliveryAddress('');
      setDeliveryLat('');
      setDeliveryLng('');
      return;
    }
    const c = clients.find((item) => item.id === clientId);
    if (c) {
      applyClientData(c);
    }
  };

  const handleAddOrderLine = () => {
    setOrderLines((prev) => {
      const last = prev[prev.length - 1];
      const nextSex = last?.sexPreference === 'MACHO' ? 'HEMBRA' : 'MACHO';
      const defaultDensity = resolveZoneDensity(zoneDensities, zoneCode, nextSex);
      return [...prev, createOrderLine(nextSex, defaultDensity)];
    });
  };

  const handleRemoveOrderLine = (lineId: string) => {
    setOrderLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== lineId) : prev));
  };

  const handleUpdateOrderLine = (
    lineId: string,
    field: 'birdsStr' | 'cagesStr' | 'densityStr' | 'sexPreference' | 'minWeightStr' | 'maxWeightStr' | 'notes',
    value: string
  ) => {
    setOrderLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        return updateOrderLineState(line, field, value, zoneDensities, zoneCode);
      })
    );
  };

  const orderLinesSummary = useMemo(() => {
    return summarizeOrderLines(orderLines, zoneDensities, zoneCode);
  }, [orderLines, zoneDensities, zoneCode]);

  const resetForm = () => {
    setOrderNotes('');
    setDeliveryAddress('');
    setDeliveryLat('');
    setDeliveryLng('');
    setSelectedClientId('');
    setClientName('');
    setClientTaxId('');
    setOrderLines([createOrderLine('MACHO')]);
    setFormError(null);
  };

  const handleCreateOrder = async (isDraft: boolean) => {
    setFormError(null);

    if (!selectedClientId || !clientName.trim()) {
      setFormError('Por favor seleccione un cliente del catálogo.');
      return;
    }

    if (orderLines.length === 0) {
      setFormError('Debe existir al menos una línea de pedido.');
      return;
    }

    for (let i = 0; i < orderLines.length; i++) {
      const line = orderLines[i];
      const cagesNum = parseInt(line.cagesStr, 10) || 0;
      if (cagesNum <= 0) {
        setFormError(`Línea ${i + 1}: el Nro. de jabas debe ser mayor a 0.`);
        return;
      }

      const minRequiredDensity = getMinDensityForSex(line.sexPreference);
      const densityNum =
        parseInt(line.densityStr, 10) || resolveZoneDensity(zoneDensities, zoneCode, line.sexPreference);
      if (!Number.isFinite(densityNum) || densityNum < minRequiredDensity || densityNum > MAX_DENSITY) {
        setFormError(
          `Línea ${i + 1}: la densidad para ${line.sexPreference === 'HEMBRA' ? 'Hembras debe ser mínimo 10' : 'Machos debe ser mínimo 8'} aves por jaula (máximo ${MAX_DENSITY}).`
        );
        return;
      }

      const calculatedBirds = cagesNum * densityNum;
      if (calculatedBirds <= 0) {
        setFormError(`Línea ${i + 1}: el Nro. de pollos calculado debe ser mayor a 0.`);
        return;
      }

      if (line.sexPreference === 'HEMBRA') {
        const hasMin = line.minWeightStr.trim() !== '';
        const hasMax = line.maxWeightStr.trim() !== '';
        if (hasMin || hasMax) {
          if (!hasMin || !hasMax) {
            setFormError(`Línea ${i + 1}: ingrese ambos pesos (mínimo y máximo) o deje ambos vacíos.`);
            return;
          }
          const minW = parseFloat(line.minWeightStr);
          const maxW = parseFloat(line.maxWeightStr);
          if (!Number.isFinite(minW) || !Number.isFinite(maxW) || minW <= 0 || maxW <= 0) {
            setFormError(`Línea ${i + 1}: el rango de peso debe ser mayor a 0 kg.`);
            return;
          }
          if (minW > maxW) {
            setFormError(`Línea ${i + 1}: el peso mínimo (${minW} kg) no puede superar al máximo (${maxW} kg).`);
            return;
          }
        }
      }
    }

    // Coordenadas del punto de entrega
    if ((deliveryLat && !deliveryLng) || (!deliveryLat && deliveryLng)) {
      setFormError('Ingrese latitud y longitud juntas para fijar el punto de entrega.');
      return;
    }
    if (deliveryLat && deliveryLng) {
      const latNum = parseFloat(deliveryLat);
      const lngNum = parseFloat(deliveryLng);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        setFormError('La latitud del punto de entrega debe estar entre -90 y 90.');
        return;
      }
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        setFormError('La longitud del punto de entrega debe estar entre -180 y 180.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const builtLines = orderLines.map((line, idx) => {
        const cagesNum = parseInt(line.cagesStr, 10) || 0;
        const minReq = getMinDensityForSex(line.sexPreference);
        const densityNum =
          parseInt(line.densityStr, 10) ||
          Math.max(minReq, resolveZoneDensity(zoneDensities, zoneCode, line.sexPreference));
        const qty = cagesNum * densityNum;
        const includeWeight =
          line.sexPreference === 'HEMBRA' &&
          line.minWeightStr.trim() !== '' &&
          line.maxWeightStr.trim() !== '';
        return {
          id: line.id || `line-${idx + 1}`,
          requested_quantity: qty,
          cages: cagesNum,
          density_birds_per_cage: densityNum,
          sex_preference: line.sexPreference as SexPreference,
          min_weight_kg: includeWeight ? parseFloat(line.minWeightStr) : 2.2,
          max_weight_kg: includeWeight ? parseFloat(line.maxWeightStr) : 2.5,
          notes: line.notes?.trim() || null,
        };
      });

      const totalQty = builtLines.reduce((acc, l) => acc + l.requested_quantity, 0);
      const totalCages = builtLines.reduce((acc, l) => acc + (l.cages || 0), 0);
      const weightedDensity = clampDensity(Math.round(totalQty / Math.max(1, totalCages)));
      const uniqueSex = new Set(builtLines.map((l) => l.sex_preference));
      const sexSummary: SexPreference = uniqueSex.size === 1 ? Array.from(uniqueSex)[0] : 'MIXTO';

      const sanitizedOrderCoords = sanitizePeruCoordinates(deliveryLat, deliveryLng);

      const payload: OrderCreatePayload = {
        client_id: selectedClientId || undefined,
        client_name: clientName.trim(),
        client_tax_id: clientTaxId.trim() || undefined,
        seller_full_name: sellerFullName || 'Juan Carlos Pérez Gálvez',
        zone_code: zoneCode,
        target_delivery_date: targetDeliveryDate,
        requested_quantity: totalQty,
        density_birds_per_cage: weightedDensity,
        min_weight_kg: Math.min(...builtLines.map((l) => l.min_weight_kg)),
        max_weight_kg: Math.max(...builtLines.map((l) => l.max_weight_kg)),
        sex_preference: sexSummary,
        notes: orderNotes.trim() || undefined,
        delivery_address: deliveryAddress.trim() || undefined,
        delivery_latitude: sanitizedOrderCoords
          ? sanitizedOrderCoords.lat
          : deliveryLat
          ? parseFloat(deliveryLat)
          : null,
        delivery_longitude: sanitizedOrderCoords
          ? sanitizedOrderCoords.lng
          : deliveryLng
          ? parseFloat(deliveryLng)
          : null,
        order_lines: builtLines,
        is_draft: isDraft,
      };

      const createdOrder = await apiClient<SalesOrder>('/comercial/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      onOrderCreated(createdOrder);

      showToast(
        builtLines.length > 1
          ? `Pedido [${createdOrder.order_number}] con ${builtLines.length} líneas generado exitosamente.`
          : `Pedido [${createdOrder.order_number}] generado exitosamente.`
      );

      resetForm();
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Error al generar pedido.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nuevo pedido"
      description="Complete los datos del requerimiento comercial. Al registrar, ingresará a la Programación para revisión y aprobación del Gestor Comercial."
      size="2xl"
    >
      <div className="space-y-5 py-2">
        {formError && (
          <div className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl text-xs text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="space-y-4">
          {/* Cabecera del Pedido: Cliente | Fecha solicitada | Observaciones */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-start">
            {/* 1. Cliente */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Cliente *
                </label>
                <button
                  type="button"
                  onClick={onOpenNewClient}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-700 dark:text-red-400 hover:underline transition-colors"
                  title="Registrar nuevo cliente en catálogo"
                >
                  <PlusCircle className="w-3 h-3" />
                  <span>+ Nuevo</span>
                </button>
              </div>

              <select
                value={selectedClientId}
                onChange={(e) => {
                  if (e.target.value === '__NEW__') {
                    onOpenNewClient();
                  } else {
                    handleSelectClient(e.target.value);
                  }
                }}
                className="w-full h-10 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600"
                required
              >
                <option value="">Seleccionar cliente...</option>
                <option value="__NEW__" className="text-red-600 font-bold bg-red-50 dark:bg-red-950/40">
                  ➕ + Registrar Nuevo Cliente en Catálogo...
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.business_name} ({c.zone_code}) {c.tax_id ? `• ${c.tax_id}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Fecha solicitada */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Fecha solicitada *
              </label>
              <Input
                type="date"
                value={targetDeliveryDate}
                readOnly
                aria-readonly="true"
                className="h-10 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 cursor-not-allowed"
                required
              />
            </div>

            {/* 3. Observaciones */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Observaciones
              </label>
              <Input
                type="text"
                placeholder="Observaciones o notas del pedido..."
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                className="h-10 text-xs font-medium"
              />
            </div>
          </div>

          {selectedClientId && (
            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Cliente: <strong>{clientName}</strong> &bull; RUC: {clientTaxId || 'S/N'} &bull; Zona: {zoneCode}
                {clients.find((c) => c.id === selectedClientId)?.address && (
                  <span>
                    {' '}&bull; Entrega: {clients.find((c) => c.id === selectedClientId)?.address}
                  </span>
                )}
              </span>
            </div>
          )}

          {/* Líneas de Pedido */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Líneas de Pedido ({orderLines.length})
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ingresa las líneas de requerimiento comercial para este pedido.
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleAddOrderLine}
                className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 text-white dark:text-slate-900 font-bold text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 self-start sm:self-auto"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Agregar línea</span>
              </Button>
            </div>

            <div className="space-y-3">
              {orderLines.map((line, idx) => (
                <div
                  key={line.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 space-y-3"
                >
                  <div>
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      Línea {idx + 1}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ingresa el nro. de jabas y la densidad (mínimo 8 para machos, 10 para hembras). El nro. de pollos se calcula automáticamente.
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 items-end">
                    {/* 1. Nro. de pollos (Calculado automáticamente) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Nro. de pollos
                        </label>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                          (Calculado)
                        </span>
                      </div>
                      <Input
                        type="number"
                        value={line.birdsStr}
                        readOnly
                        aria-readonly="true"
                        tabIndex={-1}
                        placeholder="0"
                        title="Calculado automáticamente: jabas × densidad"
                        className="h-9 text-xs bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 font-bold cursor-not-allowed border-dashed"
                      />
                    </div>

                    {/* 2. Nro. de jabas (Modificable) */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Nro. de jabas *
                      </label>
                      <Input
                        type="number"
                        min={1}
                        value={line.cagesStr}
                        onChange={(e) => handleUpdateOrderLine(line.id, 'cagesStr', e.target.value)}
                        placeholder="38"
                        className="h-9 text-xs bg-white dark:bg-slate-900 font-semibold"
                        required
                      />
                    </div>

                    {/* 3. Densidad (pollos/jaba) (Modificable) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Densidad (aves/jaba) *
                        </label>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Mín: {line.sexPreference === 'HEMBRA' ? MIN_DENSITY_HEMBRA : MIN_DENSITY_MACHO}
                        </span>
                      </div>
                      <Input
                        type="number"
                        min={line.sexPreference === 'HEMBRA' ? MIN_DENSITY_HEMBRA : MIN_DENSITY_MACHO}
                        max={MAX_DENSITY}
                        value={line.densityStr}
                        onChange={(e) => handleUpdateOrderLine(line.id, 'densityStr', e.target.value)}
                        placeholder={line.sexPreference === 'HEMBRA' ? '10' : '8'}
                        className="h-9 text-xs bg-white dark:bg-slate-900 font-semibold"
                        required
                      />
                    </div>

                    {/* 4. Sexo */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Sexo
                      </label>
                      <select
                        value={line.sexPreference}
                        onChange={(e) => handleUpdateOrderLine(line.id, 'sexPreference', e.target.value)}
                        className="w-full h-9 px-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-100"
                      >
                        <option value="MACHO">MACHO</option>
                        <option value="HEMBRA">HEMBRA</option>
                      </select>
                    </div>

                    {/* 5. Peso mínimo (kg) - Solo Hembras */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Peso mínimo (kg)
                      </label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0.5"
                        disabled={line.sexPreference !== 'HEMBRA'}
                        value={line.sexPreference === 'HEMBRA' ? line.minWeightStr : ''}
                        onChange={(e) => handleUpdateOrderLine(line.id, 'minWeightStr', e.target.value)}
                        placeholder={line.sexPreference === 'HEMBRA' ? '2.8' : '—'}
                        className={`h-9 text-xs ${
                          line.sexPreference !== 'HEMBRA'
                            ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 cursor-not-allowed'
                            : 'bg-white dark:bg-slate-900'
                        }`}
                      />
                    </div>

                    {/* 6. Peso máximo (kg) - Solo Hembras */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Peso máximo (kg)
                      </label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0.5"
                        disabled={line.sexPreference !== 'HEMBRA'}
                        value={line.sexPreference === 'HEMBRA' ? line.maxWeightStr : ''}
                        onChange={(e) => handleUpdateOrderLine(line.id, 'maxWeightStr', e.target.value)}
                        placeholder={line.sexPreference === 'HEMBRA' ? '3.2' : '—'}
                        className={`h-9 text-xs ${
                          line.sexPreference !== 'HEMBRA'
                            ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 cursor-not-allowed'
                            : 'bg-white dark:bg-slate-900'
                        }`}
                      />
                    </div>

                    {/* 7. Observaciones de la línea */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Observaciones de la línea
                      </label>
                      <Input
                        type="text"
                        value={line.notes}
                        onChange={(e) => handleUpdateOrderLine(line.id, 'notes', e.target.value)}
                        placeholder="Opcional..."
                        className="h-9 text-xs bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={orderLines.length <= 1}
                      onClick={() => handleRemoveOrderLine(line.id)}
                      className="h-8 px-3 text-xs font-bold bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                    >
                      Quitar línea
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 bg-slate-100/80 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-600 dark:text-slate-300">
                Total pedido: {orderLinesSummary.totalBirds.toLocaleString()} pollos &middot; {orderLinesSummary.totalCages.toLocaleString()} jabas
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Densidad base según Zona <strong>{zoneCode}</strong> (configurable por línea).
              </span>
            </div>
          </div>
        </div>

        {/* Botones de Envío */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-full sm:w-auto text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Cancelar
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => handleCreateOrder(true)}
            className="w-full sm:w-auto text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Guardar Borrador
          </Button>

          <Button
            type="button"
            variant="primary"
            isLoading={isSubmitting}
            onClick={() => handleCreateOrder(false)}
            className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs px-6 py-2.5 rounded-xl shadow-md shadow-red-600/20"
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            <span>Enviar Pedido a Preprogramación</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
