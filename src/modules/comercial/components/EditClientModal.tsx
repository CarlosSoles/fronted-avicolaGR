// ==============================================================================
// MODAL: EDITAR FICHA DE CLIENTE (INCLUYE DIRECCIÓN Y COORDENADAS)
// Archivo: fronted/src/modules/comercial/components/EditClientModal.tsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Client, ClientUpdatePayload } from '@/types/comercial';
import { apiClient } from '@/lib/api';

interface EditClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client | null;
  onClientUpdated: (updatedClient: Client) => void;
}

export const EditClientModal: React.FC<EditClientModalProps> = ({
  isOpen,
  onClose,
  client,
  onClientUpdated,
}) => {
  const [form, setForm] = useState({
    business_name: '',
    tax_id: '',
    zone_code: 'METROPOLITANA',
    address: '',
    contact_phone: '',
    latitude: '',
    longitude: '',
    is_active: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (client && isOpen) {
      setForm({
        business_name: client.business_name,
        tax_id: client.tax_id,
        zone_code: client.zone_code || 'METROPOLITANA',
        address: client.address || '',
        contact_phone: client.contact_phone || '',
        latitude: client.latitude != null ? String(client.latitude) : '',
        longitude: client.longitude != null ? String(client.longitude) : '',
        is_active: client.is_active,
      });
      setError(null);
    }
  }, [client, isOpen]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!client) return;
    setError(null);

    const bName = form.business_name.trim();
    const tId = form.tax_id.trim();
    if (!bName) {
      setError('La razón social o nombre comercial es obligatorio.');
      return;
    }
    if (!tId) {
      setError('El RUC o documento tributario es obligatorio.');
      return;
    }

    const latStr = form.latitude.trim();
    const lngStr = form.longitude.trim();
    let lat: number | null = null;
    let lng: number | null = null;
    if (latStr || lngStr) {
      if (!latStr || !lngStr) {
        setError('Debe ingresar latitud y longitud juntas para fijar el punto de entrega.');
        return;
      }
      lat = parseFloat(latStr);
      lng = parseFloat(lngStr);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        setError('La latitud debe estar entre -90 y 90.');
        return;
      }
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        setError('La longitud debe estar entre -180 y 180.');
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload: ClientUpdatePayload = {
        business_name: bName,
        tax_id: tId,
        zone_code: form.zone_code,
        address: form.address.trim() || undefined,
        contact_phone: form.contact_phone.trim() || undefined,
        latitude: lat,
        longitude: lng,
        is_active: form.is_active,
      };

      const updated = await apiClient<Client>(`/comercial/clients/${client.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      onClientUpdated(updated);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Error al actualizar el cliente en la base de datos.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !client) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Editar Ficha del Cliente"
      description="Actualice los datos, la dirección y las coordenadas del punto de entrega."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-900 rounded-xl text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
            Razón Social o Nombre Comercial *
          </label>
          <Input
            type="text"
            value={form.business_name}
            onChange={(e) => setForm((f) => ({ ...f, business_name: e.target.value }))}
            className="text-xs"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              RUC / Documento Tributario *
            </label>
            <Input
              type="text"
              value={form.tax_id}
              onChange={(e) => setForm((f) => ({ ...f, tax_id: e.target.value }))}
              className="text-xs font-mono"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Zona de Entrega Comercial *
            </label>
            <select
              value={form.zone_code}
              onChange={(e) => setForm((f) => ({ ...f, zone_code: e.target.value }))}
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
              Dirección de Entrega
            </label>
            <Input
              type="text"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Teléfono de Contacto
            </label>
            <Input
              type="text"
              value={form.contact_phone}
              onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))}
              className="text-xs"
            />
          </div>
        </div>

        <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
          <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
            Coordenadas Satelitales del Punto de Entrega
          </span>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Latitud (WGS84)</label>
              <Input
                type="number"
                step="any"
                placeholder="Ej: -12.046374"
                value={form.latitude}
                onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                className="text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Longitud (WGS84)</label>
              <Input
                type="number"
                step="any"
                placeholder="Ej: -77.042793"
                value={form.longitude}
                onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                className="text-xs font-mono"
              />
            </div>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            Deje ambos campos vacíos si el cliente aún no tiene un punto de entrega fijo.
          </p>
        </div>

        <div className="pt-1">
          <label className="flex items-center gap-2 cursor-pointer p-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="w-4 h-4 accent-red-600 rounded"
            />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Cliente activo en directorio</span>
          </label>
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
            {isSaving ? 'Guardando...' : 'Guardar Cambios'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
