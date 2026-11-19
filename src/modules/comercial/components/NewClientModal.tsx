// ==============================================================================
// MODAL: REGISTRAR NUEVO CLIENTE EN CATÁLOGO (+ NUEVO CLIENTE)
// Archivo: fronted/src/modules/comercial/components/NewClientModal.tsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { UserPlus, AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Client, ClientCreatePayload } from '@/types/comercial';
import { apiClient } from '@/lib/api';
import { sanitizePeruCoordinates } from '@/modules/gerencia/components/gps/gpsRoutesData';

interface NewClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  onClientCreated: (newClient: Client) => void;
  initialValues?: {
    businessName?: string;
    taxId?: string;
    zoneCode?: string;
    lat?: string;
    lng?: string;
  };
}

export const NewClientModal: React.FC<NewClientModalProps> = ({
  isOpen,
  onClose,
  clients,
  onClientCreated,
  initialValues,
}) => {
  const [businessName, setBusinessName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [zone, setZone] = useState('METROPOLITANA');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setBusinessName(initialValues?.businessName || '');
      setTaxId(initialValues?.taxId || '');
      setZone(initialValues?.zoneCode || 'METROPOLITANA');
      setAddress('');
      setPhone('');
      setLat(initialValues?.lat || '');
      setLng(initialValues?.lng || '');
      setError(null);
    }
  }, [isOpen, initialValues]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    const bName = businessName.trim();
    const tId = taxId.trim();

    if (!bName) {
      setError('La razón social o nombre comercial es obligatorio.');
      return;
    }
    if (!tId) {
      setError('El RUC o documento tributario es obligatorio.');
      return;
    }

    if (clients.some((c) => c.tax_id.toLowerCase() === tId.toLowerCase())) {
      setError(`Ya existe un cliente registrado con el RUC/DNI "${tId}".`);
      return;
    }

    let parsedLat: number | null = null;
    let parsedLng: number | null = null;
    const latStr = lat.trim();
    const lngStr = lng.trim();

    if (latStr || lngStr) {
      if (!latStr || !lngStr) {
        setError('Debe ingresar latitud y longitud juntas para fijar el punto de entrega.');
        return;
      }
      const sanitized = sanitizePeruCoordinates(latStr, lngStr);
      if (sanitized) {
        parsedLat = sanitized.lat;
        parsedLng = sanitized.lng;
      } else {
        parsedLat = parseFloat(latStr);
        parsedLng = parseFloat(lngStr);
        if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
          setError('La latitud debe ser un número entre -90 y 90.');
          return;
        }
        if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
          setError('La longitud debe ser un número entre -180 y 180.');
          return;
        }
      }
    }

    setIsSaving(true);
    try {
      const payload: ClientCreatePayload = {
        business_name: bName,
        tax_id: tId,
        zone_code: zone,
        address: address.trim() || undefined,
        contact_phone: phone.trim() || undefined,
        latitude: parsedLat,
        longitude: parsedLng,
        is_active: true,
      };

      const created = await apiClient<Client>('/comercial/clients', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      onClientCreated(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Error al persistir el cliente en la base de datos.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Nuevo Cliente en Catálogo"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-900 rounded-xl text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Razón Social o Nombre Comercial *
            </label>
            <Input
              type="text"
              placeholder="Ej: Inversiones Avícolas Lurín S.A.C."
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="text-xs"
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                RUC / Documento Tributario *
              </label>
              <Input
                type="text"
                placeholder="Ej: 20601234987"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="text-xs"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Zona de Entrega Comercial *
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              >
                <option value="METROPOLITANA">Metropolitana (Lima)</option>
                <option value="NORTE">Zona Norte</option>
                <option value="CENTRO">Zona Centro</option>
                <option value="SUR">Zona Sur</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Dirección
              </label>
              <Input
                type="text"
                placeholder="Ej: Av. Industrial 450, Lurín"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="text-xs"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Dirección del punto de entrega habitual. Se autocompletará al elegir el cliente en un pedido.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Teléfono de Contacto
              </label>
              <Input
                type="text"
                placeholder="Ej: +51 987 654 321"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="flex items-start justify-between gap-2 mb-2">
              <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Coordenadas Satelitales del Punto de Entrega
              </span>
              <span className="text-[10px] font-bold text-slate-400">Opcional</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Latitud (WGS84)</label>
                <Input
                  type="number"
                  step="any"
                  placeholder="Ej: -12.046374"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Longitud (WGS84)</label>
                <Input
                  type="number"
                  step="any"
                  placeholder="Ej: -77.042793"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Recomendado: regístrelas ahora para que cada pedido de este cliente cargue solo su punto de entrega.
              En Google Maps: clic derecho sobre el punto → copiar coordenadas.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            className="bg-red-600 hover:bg-red-700 text-white font-bold"
            disabled={isSaving}
          >
            {isSaving ? (
              <span>Guardando...</span>
            ) : (
              <span className="flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Guardar y Seleccionar Cliente</span>
              </span>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
