// ==============================================================================
// MODAL: SEGUIMIENTO DE RUTA DEL TRANSPORTE (SOLO LECTURA)
// Archivo: fronted/src/modules/comercial/components/TrackingRouteModal.tsx
// ==============================================================================

import React from 'react';
import { Truck } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { SalesOrder } from '@/types/comercial';
import { LazyFlotaGpsMap as FlotaGpsMap } from '@/modules/gerencia/components/gps/LazyFlotaGpsMap';
import { gpsSimulationStore } from '@/modules/gerencia/components/gps/gpsSimulationStore';

interface TrackingRouteModalProps {
  order: SalesOrder | null;
  onClose: () => void;
}

export const TrackingRouteModal: React.FC<TrackingRouteModalProps> = ({ order, onClose }) => {
  if (!order) return null;

  const truckId = gpsSimulationStore
    .getTrucks()
    .find((t: { orderId?: string; id: string }) => t.orderId === order.order_number)?.id;

  return (
    <Modal
      isOpen={!!order}
      onClose={onClose}
      title={`Seguimiento de Ruta — ${order.order_number}`}
      description={`${order.client_name} • ${order.assigned_farm_code || 'Granja'} ${order.assigned_barn_code || ''}`}
      size="2xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200">
            <Truck className="w-3.5 h-3.5" />
            {order.transport_plate || 'Sin placa'}
          </span>
          {order.transport_driver_name && (
            <span className="text-slate-600 dark:text-slate-300">
              Chofer: <strong>{order.transport_driver_name}</strong>
            </span>
          )}
          {order.transport_driver_phone && (
            <span className="text-slate-600 dark:text-slate-300 font-mono">
              {order.transport_driver_phone}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold">
            {order.dispatch_phase === 'EN_TRANSITO'
              ? 'En tránsito'
              : order.dispatch_phase === 'EN_GRANJA_CARGANDO'
              ? 'Cargando en granja'
              : order.dispatch_phase === 'ENTREGADO_CONFORME'
              ? 'Entregado'
              : 'Transporte asignado'}
          </span>
        </div>

        <FlotaGpsMap
          initialSelectedTruckId={truckId}
          readOnly={true}
        />
      </div>
    </Modal>
  );
};
