import { useState } from 'react';
import {
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PropertyThumb } from './PropertyThumb';
import {
  type ClientPropertyType,
  type ClientRecord,
  type ClientStage,
  type LanguageCode,
  type PropertyRecord,
  type ReminderPriority,
  CLIENT_STAGE_LABELS,
  PROPERTY_TYPE_LABELS,
  URGENCY_LABELS,
  buildWhatsAppUrl,
  formatBudgetRange,
  formatPriceINR,
  getTodayIsoDate,
} from '../types/crm';

interface ClientsViewProps {
  clients: ClientRecord[];
  properties: PropertyRecord[];
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
  onGoToIntake: () => void;
  onUpdateStage: (clientId: string, stage: ClientStage) => Promise<void>;
  onUpdateWhatsApp: (
    clientId: string,
    payload: {
      matchedPropertyIds: string[];
      whatsappSummaryEn: string;
      whatsappSummaryGu: string;
    }
  ) => Promise<void>;
  onCreateReminder: (payload: {
    clientId: string;
    clientName: string;
    clientPhone: string;
    dueDate: string;
    dueTime: string;
    reason: string;
    priority: ReminderPriority;
  }) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ClientsView({
  clients,
  properties,
  isAuthenticated,
  onRequestSignIn,
  onGoToIntake,
  onUpdateStage,
  onUpdateWhatsApp,
  onCreateReminder,
  onDeleteClient,
  onNotify,
}: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ClientPropertyType>('all');
  const [stageFilter, setStageFilter] = useState<'all' | ClientStage>('all');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [waLang, setWaLang] = useState<LanguageCode>('gu');
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Quick reminder form inside drawer
  const [showRemForm, setShowRemForm] = useState(false);
  const [remDate, setRemDate] = useState(getTodayIsoDate());
  const [remTime, setRemTime] = useState('11:00');
  const [remReason, setRemReason] = useState('');
  const [remPriority, setRemPriority] = useState<ReminderPriority>('medium');

  const activeClient = clients.find((c) => c.id === activeId) || null;

  const filtered = clients.filter((c) => {
    if (typeFilter !== 'all' && c.propertyType !== typeFilter) return false;
    if (stageFilter !== 'all' && c.stage !== stageFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openClient = (client: ClientRecord) => {
    setActiveId(client.id);
    setWaLang(client.preferredLanguage);
    setShowRemForm(false);
    setConfirmDeleteId(null);
  };

  const handleRegenerate = async (client: ClientRecord) => {
    setRegenerating(true);
    try {
      const matched = properties.filter((p) => client.matchedPropertyIds.includes(p.id));
      const reqSummary = `${PROPERTY_TYPE_LABELS[client.propertyType]}${client.bhk > 0 ? ` · ${client.bhk} BHK` : ''}${client.location ? ` · ${client.location}` : ''} · ${formatBudgetRange(client.budgetMinLakhs, client.budgetMaxLakhs)}`;
      const res = await fetch('/api/ai/whatsapp-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: client.name,
          language: waLang,
          requirementSummary: reqSummary,
          followUpDate: '',
          customNote: client.notes,
          properties: matched.map((p) => ({
            id: p.id,
            code: p.code,
            title: p.title,
            propertyType: p.propertyType,
            location: p.location,
            city: p.city,
            bhk: p.bhk,
            priceLakhs: p.priceLakhs,
            areaSqFt: p.areaSqFt,
            possession: p.possession,
            description: p.description,
            descriptionGu: p.descriptionGu,
            listingUrl: p.listingUrl,
            status: p.status,
            highlights: p.highlights,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not regenerate summary.');

      await onUpdateWhatsApp(client.id, {
        matchedPropertyIds: client.matchedPropertyIds,
        whatsappSummaryEn: waLang === 'en' ? data.summary : client.whatsappSummaryEn,
        whatsappSummaryGu: waLang === 'gu' ? data.summary : client.whatsappSummaryGu,
      });
      onNotify(`Updated ${waLang === 'gu' ? 'Gujarati' : 'English'} WhatsApp summary.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to refresh summary.', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handleAddReminder = async (client: ClientRecord) => {
    if (!remDate || !remReason.trim()) return;
    await onCreateReminder({
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      dueDate: remDate,
      dueTime: remTime,
      reason: remReason.trim(),
      priority: remPriority,
    });
    setRemReason('');
    setShowRemForm(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h3 className="text-base font-semibold text-slate-900">Sign in to manage pr369 clients</h3>
        <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
          Your extracted client profiles, phone numbers, and WhatsApp summaries are securely stored
          in your private workspace.
        </p>
        <button
          type="button"
          onClick={onRequestSignIn}
          className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, area..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'flat', label: 'Flat' },
                { id: 'row_house', label: 'Row House' },
                { id: 'bungalow', label: 'Bungalow' },
                { id: 'land', label: 'Land' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | ClientStage)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0F5132] focus:outline-none"
          >
            <option value="all">All Stages</option>
            {Object.entries(CLIENT_STAGE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onGoToIntake}
          className="px-4 py-2 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          New Voice / Text Intake
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            {clients.length === 0 ? 'No saved clients yet' : 'No clients match your filters'}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            {clients.length === 0
              ? 'Process your first voice note or inquiry text in Intake to add a lead automatically.'
              : 'Try broadening your search or stage filter.'}
          </p>
          {clients.length === 0 && (
            <button
              type="button"
              onClick={onGoToIntake}
              className="mt-5 px-4 py-2 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors cursor-pointer"
            >
              Open Intake Workspace
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Requirement</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4 text-right">Budget</th>
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4 text-right">Matches</th>
                <th className="py-3 px-4 text-right">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((client) => {
                const waText =
                  client.preferredLanguage === 'gu'
                    ? client.whatsappSummaryGu || client.whatsappSummaryEn
                    : client.whatsappSummaryEn || client.whatsappSummaryGu;
                return (
                  <tr
                    key={client.id}
                    onClick={() => openClient(client)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{client.name}</div>
                      <div className="text-xs font-mono tabular-nums text-slate-500">
                        {client.phone || 'No phone'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700">
                      {PROPERTY_TYPE_LABELS[client.propertyType]}
                      {client.bhk > 0 ? ` · ${client.bhk} BHK` : ''}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                      {client.location || 'Flexible'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatBudgetRange(client.budgetMinLakhs, client.budgetMaxLakhs)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {URGENCY_LABELS[client.urgency]}
                    </td>
                    <td
                      className="py-3.5 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {client.stage === 'closed' || client.stage === 'lost' ? (
                        <span className="text-xs text-slate-600">
                          {CLIENT_STAGE_LABELS[client.stage]}
                        </span>
                      ) : (
                        <select
                          value={client.stage}
                          onChange={(e) =>
                            onUpdateStage(client.id, e.target.value as ClientStage)
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                        >
                          {Object.entries(CLIENT_STAGE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {client.matchedPropertyIds.length}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={buildWhatsAppUrl(client.phone, waText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:underline"
                      >
                        Share ({client.preferredLanguage === 'gu' ? 'GU' : 'EN'})
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Client Detail Drawer */}
      {activeClient && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
          onClick={() => setActiveId(null)}
        >
          <div
            className="w-full max-w-xl h-full overflow-y-auto bg-white border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{activeClient.name}</h3>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {activeClient.phone || 'No phone number'} · {CLIENT_STAGE_LABELS[activeClient.stage]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveId(null)}
                aria-label="Close drawer"
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1">
              {/* Requirement overview */}
              <div className="grid grid-cols-2 gap-4 text-sm pb-5 border-b border-slate-100">
                <div>
                  <span className="text-xs text-slate-500">Property type</span>
                  <div className="font-medium text-slate-900">
                    {PROPERTY_TYPE_LABELS[activeClient.propertyType]}
                    {activeClient.bhk > 0 ? ` · ${activeClient.bhk} BHK` : ''}
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Budget</span>
                  <div className="font-mono tabular-nums font-medium text-slate-900">
                    {formatBudgetRange(activeClient.budgetMinLakhs, activeClient.budgetMaxLakhs)}
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Location</span>
                  <div className="font-medium text-slate-900">
                    {activeClient.location || 'Flexible'}
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Urgency / Purpose</span>
                  <div className="font-medium text-slate-900 capitalize">
                    {activeClient.urgency} · {activeClient.purpose}
                  </div>
                </div>
              </div>

              {activeClient.interactionSummary && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-1">Interaction summary</h4>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {activeClient.interactionSummary}
                  </p>
                </div>
              )}

              {/* Quick Schedule Follow-up */}
              <div className="pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700">Follow-up reminder</h4>
                  <button
                    type="button"
                    onClick={() => setShowRemForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    {showRemForm ? 'Cancel' : 'Add Reminder'}
                  </button>
                </div>
                {showRemForm && (
                  <div className="mt-3 space-y-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div className="grid grid-cols-3 gap-2.5">
                      <input
                        type="date"
                        value={remDate}
                        onChange={(e) => setRemDate(e.target.value)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="time"
                        value={remTime}
                        onChange={(e) => setRemTime(e.target.value)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <select
                        value={remPriority}
                        onChange={(e) => setRemPriority(e.target.value as ReminderPriority)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={remReason}
                      onChange={(e) => setRemReason(e.target.value)}
                      placeholder="Follow-up reason (e.g. Confirm Saturday site visit)"
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddReminder(activeClient)}
                      disabled={!remReason.trim()}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F5132] rounded-md hover:bg-[#0B3D26] disabled:opacity-50 cursor-pointer"
                    >
                      Save Reminder
                    </button>
                  </div>
                )}
              </div>

              {/* Matched properties */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-700 mb-3">
                  Matched properties ({activeClient.matchedPropertyIds.length})
                </h4>
                <div className="space-y-3">
                  {activeClient.matchedPropertyIds.map((pid) => {
                    const p = properties.find((x) => x.id === pid);
                    if (!p) return null;
                    return (
                      <div key={pid} className="flex items-center gap-3">
                        <PropertyThumb
                          src={p.imageUrl}
                          alt={p.title}
                          propertyType={p.propertyType}
                          className="w-14 h-11 rounded-md shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {p.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            {p.location} · {formatPriceINR(p.priceLakhs)}
                          </div>
                        </div>
                        {p.listingUrl && (
                          <a
                            href={p.listingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-400 hover:text-slate-900 p-1"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                  {activeClient.matchedPropertyIds.length === 0 && (
                    <p className="text-xs text-slate-500">No properties linked yet.</p>
                  )}
                </div>
              </div>

              {/* WhatsApp Summary */}
              <div className="pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-semibold text-slate-700">WhatsApp summary</h4>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md">
                      <button
                        type="button"
                        onClick={() => setWaLang('gu')}
                        className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                          waLang === 'gu' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        ગુજરાતી
                      </button>
                      <button
                        type="button"
                        onClick={() => setWaLang('en')}
                        className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                          waLang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        English
                      </button>
                    </div>
                    {activeClient.stage !== 'closed' && activeClient.stage !== 'lost' && (
                      <button
                        type="button"
                        onClick={() => handleRegenerate(activeClient)}
                        disabled={regenerating}
                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
                        title="Regenerate WhatsApp summary"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`}
                        />
                      </button>
                    )}
                  </div>
                </div>

                {(() => {
                  const text =
                    waLang === 'gu'
                      ? activeClient.whatsappSummaryGu
                      : activeClient.whatsappSummaryEn;
                  return (
                    <>
                      <div
                        className={`rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed ${
                          waLang === 'gu' ? 'font-gujarati' : ''
                        }`}
                      >
                        {text || 'No summary generated for this language yet.'}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!text) return;
                            await navigator.clipboard.writeText(text);
                            setCopied(true);
                            onNotify('Copied WhatsApp summary.', 'success');
                            window.setTimeout(() => setCopied(false), 1600);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-[#0F5132]" /> : <Copy className="w-3.5 h-3.5" />}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                        <a
                          href={buildWhatsAppUrl(activeClient.phone, text)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26]"
                        >
                          Share on WhatsApp
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between">
              {confirmDeleteId === activeClient.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-700">Delete this lead?</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteClient(activeClient.id);
                      setActiveId(null);
                      setConfirmDeleteId(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2.5 py-1.5 text-xs text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(activeClient.id)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Client
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
