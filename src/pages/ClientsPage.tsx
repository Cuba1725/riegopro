import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  ChevronRight,
  MapPin,
  Pencil,
  Phone,
  Plus,
  PlusCircle,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  createClient,
  createProperty,
  deleteClient,
  deleteProperty,
  updateClient,
  updateProperty,
} from '../db/clientsRepo';
import { db } from '../db/database';
import type { Client, Property } from '../types/domain';

interface ClientsPageProps {
  onStartServiceForClient: (client: Client, property?: Property) => void;
}

export function ClientsPage({ onStartServiceForClient }: ClientsPageProps) {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Form cliente
  const [showClientForm, setShowClientForm] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cNotes, setCNotes] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);
  const [propertyError, setPropertyError] = useState<string | null>(null);
  const [operationBusy, setOperationBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Form propiedad
  const [propClientId, setPropClientId] = useState<string | null>(null);
  const [editingProp, setEditingProp] = useState<Property | null>(null);
  const [pLabel, setPLabel] = useState('');
  const [pAddress, setPAddress] = useState('');
  const [pLocality, setPLocality] = useState('');
  const [pNotes, setPNotes] = useState('');

  // Confirmaciones
  const [deleteClientTarget, setDeleteClientTarget] = useState<Client | null>(null);
  const [deletePropTarget, setDeletePropTarget] = useState<Property | null>(null);

  const clients =
    useLiveQuery(async () => {
      const all = await db.clients.toArray();
      return all.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, []) ?? [];

  const properties = useLiveQuery(() => db.properties.toArray(), []) ?? [];
  const services = useLiveQuery(() => db.services.toArray(), []) ?? [];

  const normalizedQuery = query.trim().toLowerCase();
  const filteredClients = clients.filter((client) => {
    if (!normalizedQuery) return true;
    if (client.name.toLowerCase().includes(normalizedQuery)) return true;
    if (client.phone.toLowerCase().includes(normalizedQuery)) return true;
    const props = properties.filter((p) => p.clientId === client.id);
    return props.some(
      (p) =>
        p.address.toLowerCase().includes(normalizedQuery) ||
        p.locality.toLowerCase().includes(normalizedQuery)
    );
  });

  const openNewClient = () => {
    setEditingClient(null);
    setCName('');
    setCPhone('');
    setCEmail('');
    setCNotes('');
    setClientError(null);
    setShowClientForm(true);
  };

  const openEditClient = (client: Client) => {
    setEditingClient(client);
    setCName(client.name);
    setCPhone(client.phone);
    setCEmail(client.email ?? '');
    setCNotes(client.notes ?? '');
    setClientError(null);
    setShowClientForm(true);
  };

  const handleSaveClient = async () => {
    if (operationBusy) return;
    if (!cName.trim()) {
      setClientError('El nombre es obligatorio.');
      return;
    }
    setClientError(null);
    setOperationBusy(true);
    try {
      if (editingClient) {
        await updateClient(editingClient.id, { name: cName, phone: cPhone, email: cEmail, notes: cNotes });
      } else {
        const created = await createClient({ name: cName, phone: cPhone, email: cEmail, notes: cNotes });
        setExpandedId(created.id);
      }
      setShowClientForm(false);
    } catch (error) {
      setClientError(error instanceof Error ? `No se pudo guardar el cliente: ${error.message}. Puedes reintentar.` : 'No se pudo guardar el cliente. Puedes reintentar.');
    } finally {
      setOperationBusy(false);
    }
  };

  const openNewProperty = (clientId: string) => {
    setPropertyError(null);
    setPropClientId(clientId);
    setEditingProp(null);
    setPLabel('');
    setPAddress('');
    setPLocality('');
    setPNotes('');
  };

  const openEditProperty = (prop: Property) => {
    setPropertyError(null);
    setPropClientId(prop.clientId);
    setEditingProp(prop);
    setPLabel(prop.label);
    setPAddress(prop.address);
    setPLocality(prop.locality);
    setPNotes(prop.notes ?? '');
  };

  const handleSaveProperty = async () => {
    if (!propClientId || operationBusy) return;
    if (!pAddress.trim()) {
      setPropertyError('La dirección es obligatoria.');
      return;
    }
    setPropertyError(null);
    setOperationBusy(true);
    try {
      if (editingProp) {
        await updateProperty(editingProp.id, { label: pLabel, address: pAddress, locality: pLocality, notes: pNotes });
      } else {
        await createProperty({ clientId: propClientId, label: pLabel || 'Propiedad principal', address: pAddress, locality: pLocality, notes: pNotes });
      }
      setPropClientId(null);
      setEditingProp(null);
    } catch (error) {
      setPropertyError(error instanceof Error ? `No se pudo guardar la propiedad: ${error.message}. Puedes reintentar.` : 'No se pudo guardar la propiedad. Puedes reintentar.');
    } finally {
      setOperationBusy(false);
    }
  };

  const handleConfirmDeleteClient = async () => {
    if (!deleteClientTarget || operationBusy) return;
    setOperationBusy(true);
    setDeleteError(null);
    try {
      await deleteClient(deleteClientTarget.id);
      if (expandedId === deleteClientTarget.id) setExpandedId(null);
      setDeleteClientTarget(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? `No se pudo eliminar el cliente: ${error.message}. Puedes reintentar.` : 'No se pudo eliminar el cliente. Puedes reintentar.');
    } finally {
      setOperationBusy(false);
    }
  };

  const handleConfirmDeleteProp = async () => {
    if (!deletePropTarget || operationBusy) return;
    setOperationBusy(true);
    setDeleteError(null);
    try {
      await deleteProperty(deletePropTarget.id);
      setDeletePropTarget(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? `No se pudo eliminar la propiedad: ${error.message}. Puedes reintentar.` : 'No se pudo eliminar la propiedad. Puedes reintentar.');
    } finally {
      setOperationBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-24">
      <header
        className="sticky top-0 z-20 space-y-3 border-b border-[#DADADA] bg-[#F4F4F4] px-4 pb-3 text-[#262626]"
        style={{ paddingTop: 'calc(0.9rem + var(--rp-safe-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display font-semibold text-2xl ">Clientes</h1>
            <p className="text-xs tabular-nums text-neutral-500">
              {clients.length} {clients.length === 1 ? 'cliente registrado' : 'clientes registrados'}
            </p>
          </div>
          <button
            type="button"
            onClick={openNewClient}
            className="min-h-11 px-3.5 rounded-xl bg-[#FF8C00] text-[#262626] font-semibold text-xs flex items-center gap-1.5 active:bg-[#E07B00]"
          >
            <UserPlus className="w-4 h-4" />
            Nuevo
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar cliente, teléfono o localidad…"
            className="w-full min-h-11 rounded-xl border border-[#D4D4D4] bg-[#EEEEEE] pl-9 pr-3 text-sm text-[#262626] placeholder:text-neutral-500 focus:border-[#FF8C00] focus:bg-[#F4F4F4] focus:outline-none"
          />
        </div>
      </header>

      <main className="px-4 py-4 max-w-2xl mx-auto space-y-3">
        {showClientForm && (
          <section className="bg-[#F4F4F4] border border-[#FF8C00]/50 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-lg text-[#262626]">
                {editingClient ? 'Editar cliente' : 'Nuevo cliente'}
              </h2>
              <button
                type="button"
                aria-label="Cerrar formulario"
                disabled={operationBusy}
                onClick={() => setShowClientForm(false)}
                className="p-1 text-neutral-500 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {clientError && <p className="text-xs font-semibold text-red-700">{clientError}</p>}

            <input
              type="text"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Nombre o razón social *"
              className="w-full min-h-11 rounded-xl border border-[#DADADA] bg-[#EEEEEE] px-3 text-sm focus:border-[#FF8C00] focus:bg-[#F4F4F4] focus:outline-none"
            />
            <input
              type="tel"
              value={cPhone}
              onChange={(e) => setCPhone(e.target.value)}
              placeholder="Teléfono"
              className="w-full min-h-11 rounded-xl border border-[#DADADA] bg-[#EEEEEE] px-3 text-sm tabular-nums focus:border-[#FF8C00] focus:bg-[#F4F4F4] focus:outline-none"
            />
            <input
              type="email"
              value={cEmail}
              onChange={(e) => setCEmail(e.target.value)}
              placeholder="Correo electrónico (opcional)"
              className="w-full min-h-11 rounded-xl border border-[#DADADA] bg-[#EEEEEE] px-3 text-sm focus:border-[#FF8C00] focus:bg-[#F4F4F4] focus:outline-none"
            />
            <textarea
              rows={2}
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
              placeholder="Notas internas del cliente (opcional)"
              className="w-full rounded-xl border border-[#DADADA] bg-[#EEEEEE] px-3 py-2 text-sm focus:border-[#FF8C00] focus:bg-[#F4F4F4] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSaveClient()}
              disabled={operationBusy}
              className="w-full min-h-12 rounded-xl bg-[#FF8C00] text-[#262626] font-semibold text-sm "
            >
              {operationBusy ? 'Guardando…' : editingClient ? 'Guardar cambios' : 'Crear cliente'}
            </button>
          </section>
        )}

        {filteredClients.length === 0 ? (
          <div className="bg-[#F4F4F4] border border-dashed border-[#DADADA] rounded-xl p-6 text-center space-y-2">
            <p className="font-display font-semibold text-lg text-[#262626]">
              {query ? 'Sin coincidencias' : 'Aún no hay clientes'}
            </p>
            <p className="text-sm text-neutral-600">
              {query
                ? 'Prueba con otro nombre, teléfono o localidad.'
                : 'Agrega tu primer cliente para asociar propiedades y servicios.'}
            </p>
          </div>
        ) : (
          filteredClients.map((client) => {
            const isOpen = expandedId === client.id;
            const clientProps = properties.filter((p) => p.clientId === client.id);
            const serviceCount = services.filter((s) => s.clientId === client.id).length;

            return (
              <section
                key={client.id}
                className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId((prev) => (prev === client.id ? null : client.id))}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left active:bg-[#EEEEEE]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[15px] text-[#262626] truncate">{client.name}</p>
                    <p className="text-xs text-neutral-600 flex items-center gap-3 mt-0.5 tabular-nums flex-wrap">
                      {client.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#B25E00]" />
                          {client.phone}
                        </span>
                      )}
                      <span>{clientProps.length} prop.</span>
                      <span>{serviceCount} serv.</span>
                    </p>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="w-5 h-5 text-[#B25E00] shrink-0" />
                  ) : (
                    <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="border-t border-[#DADADA] bg-[#EEEEEE] p-3.5 space-y-3">
                    {client.email && (
                      <p className="text-xs text-neutral-700">Correo: {client.email}</p>
                    )}
                    {client.notes && (
                      <p className="text-xs text-neutral-700 bg-[#F4F4F4] border border-[#DADADA] rounded p-2">
                        {client.notes}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => onStartServiceForClient(client, clientProps[0])}
                        className="min-h-10 rounded bg-[#FF8C00] text-[#262626] font-semibold text-xs flex items-center justify-center gap-1"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Servicio
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditClient(client)}
                        className="flex min-h-10 items-center justify-center gap-1 rounded-xl border border-[#D4D4D4] bg-[#F4F4F4] text-xs font-semibold text-[#262626] active:bg-[#E8E8E8]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteClientTarget(client);
                        }}
                        className="min-h-10 rounded border border-red-200 bg-red-50 text-red-700 font-semibold text-xs flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Borrar
                      </button>
                    </div>

                    {/* Propiedades del cliente */}
                    <div className="pt-2 border-t border-[#DADADA] space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-neutral-600 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#B25E00]" />
                          Propiedades / ubicaciones
                        </h3>
                        <button
                          type="button"
                          onClick={() => openNewProperty(client.id)}
                          className="text-xs font-semibold text-[#262626] inline-flex items-center gap-1 underline decoration-[#FF8C00] decoration-2"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Agregar
                        </button>
                      </div>

                      {propClientId === client.id && (
                        <div className="bg-[#F4F4F4] border border-[#FF8C00]/50 rounded p-3 space-y-2">
                          {propertyError && <p role="alert" className="text-xs font-semibold text-red-700">{propertyError}</p>}
                          <input
                            type="text"
                            value={pLabel}
                            onChange={(e) => setPLabel(e.target.value)}
                            placeholder="Nombre (ej: Casa, Parque norte)"
                            className="w-full min-h-10 rounded-xl border border-[#DADADA] bg-[#F4F4F4] px-2.5 text-sm focus:border-[#FF8C00] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={pAddress}
                            onChange={(e) => setPAddress(e.target.value)}
                            placeholder="Dirección *"
                            className="w-full min-h-10 rounded-xl border border-[#DADADA] bg-[#F4F4F4] px-2.5 text-sm focus:border-[#FF8C00] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={pLocality}
                            onChange={(e) => setPLocality(e.target.value)}
                            placeholder="Localidad"
                            className="w-full min-h-10 rounded-xl border border-[#DADADA] bg-[#F4F4F4] px-2.5 text-sm focus:border-[#FF8C00] focus:outline-none"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPropertyError(null);
                                setPropClientId(null);
                                setEditingProp(null);
                              }}
                              className="flex-1 min-h-10 rounded-xl border border-[#DADADA] bg-[#F4F4F4] text-xs font-semibold "
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveProperty()}
                              disabled={operationBusy}
                              className="flex-1 min-h-10 rounded bg-[#FF8C00] text-[#262626] text-xs font-semibold "
                            >
                              {operationBusy ? 'Guardando…' : 'Guardar'}
                            </button>
                          </div>
                        </div>
                      )}

                      {clientProps.length === 0 ? (
                        <p className="text-xs text-neutral-500 italic">
                          Sin propiedades registradas.
                        </p>
                      ) : (
                        clientProps.map((prop) => (
                          <div
                            key={prop.id}
                            className="bg-[#F4F4F4] border border-[#DADADA] rounded p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#262626] truncate">
                                {prop.label}
                              </p>
                              <p className="text-xs text-neutral-600 truncate">
                                {prop.address}
                                {prop.locality ? `, ${prop.locality}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label="Nuevo servicio en esta propiedad"
                                onClick={() => onStartServiceForClient(client, prop)}
                                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-[#FFF1DF] text-[#262626]"
                              >
                                <PlusCircle className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label="Editar propiedad"
                                onClick={() => openEditProperty(prop)}
                                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-[#EAEAEA] text-[#262626]"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label="Eliminar propiedad"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeletePropTarget(prop);
                                }}
                                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-red-50 text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })
        )}
      </main>

      <ConfirmDialog
        open={deleteClientTarget !== null}
        title="Eliminar cliente"
        message={`¿Eliminar a "${deleteClientTarget?.name ?? ''}" y sus propiedades? Los servicios ya registrados se conservarán en el historial con sus datos originales.`}
        confirmLabel={operationBusy ? 'Eliminando…' : 'Eliminar'}
        errorMessage={deleteError}
        busy={operationBusy}
        onConfirm={() => void handleConfirmDeleteClient()}
        onCancel={() => setDeleteClientTarget(null)}
      />

      <ConfirmDialog
        open={deletePropTarget !== null}
        title="Eliminar propiedad"
        message={`¿Seguro que quieres eliminar la propiedad "${deletePropTarget?.label ?? ''}"?`}
        confirmLabel={operationBusy ? 'Eliminando…' : 'Eliminar'}
        errorMessage={deleteError}
        busy={operationBusy}
        onConfirm={() => void handleConfirmDeleteProp()}
        onCancel={() => setDeletePropTarget(null)}
      />
    </div>
  );
}
