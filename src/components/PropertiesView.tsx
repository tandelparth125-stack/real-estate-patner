import { useState, type FormEvent } from 'react';
import {
  ExternalLink,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PROPERTY_IMAGES } from '../data/sampleProperties';
import { PropertyThumb } from './PropertyThumb';
import {
  type PropertyRecord,
  type PropertyStatus,
  type PropertyType,
  PROPERTY_STATUS_LABELS,
  PROPERTY_TYPE_LABELS,
  formatPriceINR,
} from '../types/crm';

interface PropertiesViewProps {
  properties: PropertyRecord[];
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
  onSeedCatalog: () => Promise<void>;
  onCreateProperty: (
    input: Omit<PropertyRecord, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>
  ) => Promise<void>;
  onUpdateProperty: (
    id: string,
    input: Pick<
      PropertyRecord,
      | 'code'
      | 'title'
      | 'propertyType'
      | 'location'
      | 'city'
      | 'bhk'
      | 'priceLakhs'
      | 'areaSqFt'
      | 'possession'
      | 'description'
      | 'descriptionGu'
      | 'listingUrl'
      | 'imageUrl'
      | 'highlights'
    >
  ) => Promise<void>;
  onUpdateStatus: (id: string, status: PropertyStatus) => Promise<void>;
  onDeleteProperty: (id: string) => Promise<void>;
}

const EMPTY_FORM = {
  code: '',
  title: '',
  propertyType: 'flat' as PropertyType,
  location: '',
  city: 'Surat',
  bhk: 3,
  priceLakhs: 85,
  areaSqFt: 1800,
  possession: 'Ready to Move',
  description: '',
  descriptionGu: '',
  listingUrl: 'https://pr369.in/properties/',
  imageUrl: PROPERTY_IMAGES.flat,
  status: 'available' as PropertyStatus,
  highlightsText: '',
};

export function PropertiesView({
  properties,
  isAuthenticated,
  onRequestSignIn,
  onSeedCatalog,
  onCreateProperty,
  onUpdateProperty,
  onUpdateStatus,
  onDeleteProperty,
}: PropertiesViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PropertyType>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = properties.filter((p) => {
    if (typeFilter !== 'all' && p.propertyType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openAddModal = () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setEditingId(null);
    const nextNum = 101 + properties.length;
    setForm({
      ...EMPTY_FORM,
      code: `PR-${nextNum}`,
      listingUrl: `https://pr369.in/properties/PR-${nextNum}`,
    });
    setModalOpen(true);
  };

  const openEditModal = (prop: PropertyRecord) => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    if (prop.status === 'sold') return;
    setEditingId(prop.id);
    setForm({
      code: prop.code,
      title: prop.title,
      propertyType: prop.propertyType,
      location: prop.location,
      city: prop.city,
      bhk: prop.bhk,
      priceLakhs: prop.priceLakhs,
      areaSqFt: prop.areaSqFt,
      possession: prop.possession,
      description: prop.description,
      descriptionGu: prop.descriptionGu,
      listingUrl: prop.listingUrl,
      imageUrl: prop.imageUrl || PROPERTY_IMAGES[prop.propertyType],
      status: prop.status,
      highlightsText: prop.highlights.join(', '),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.location.trim() || !form.description.trim()) return;
    setSubmitting(true);
    try {
      const highlights = form.highlightsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);
      const base = {
        code: form.code.trim() || 'PR-NEW',
        title: form.title.trim(),
        propertyType: form.propertyType,
        location: form.location.trim(),
        city: form.city.trim() || 'Surat',
        bhk: form.propertyType === 'land' ? 0 : Math.max(0, Number(form.bhk) || 0),
        priceLakhs: Math.max(0, Number(form.priceLakhs) || 0),
        areaSqFt: Math.max(0, Number(form.areaSqFt) || 0),
        possession: form.possession.trim(),
        description: form.description.trim(),
        descriptionGu: form.descriptionGu.trim(),
        listingUrl: form.listingUrl.trim(),
        imageUrl: form.imageUrl.trim() || PROPERTY_IMAGES[form.propertyType],
        highlights,
      };
      if (editingId) {
        await onUpdateProperty(editingId, base);
      } else {
        await onCreateProperty({ ...base, status: 'available' });
      }
      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeed = async () => {
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setSeeding(true);
    try {
      await onSeedCatalog();
    } finally {
      setSeeding(false);
    }
  };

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
              placeholder="Search title, code, location..."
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
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {isAuthenticated && properties.length === 0 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {seeding ? 'Loading...' : 'Load Sample Catalog'}
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Property
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            {properties.length === 0 ? 'No properties in your catalog yet' : 'No matching listings'}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
            {properties.length === 0
              ? 'Load 8 starter Gujarat listings or add your own flats, row houses, bungalows, and land plots.'
              : 'Adjust your search term or property type filter.'}
          </p>
          {properties.length === 0 && (
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors cursor-pointer"
              >
                {seeding ? 'Loading catalog...' : 'Load Sample Catalog'}
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Add Manually
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((prop) => (
            <article
              key={prop.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <PropertyThumb
                src={prop.imageUrl}
                alt={prop.title}
                propertyType={prop.propertyType}
                className="w-full h-48"
              />
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">{prop.code}</span>
                  <span>
                    {PROPERTY_TYPE_LABELS[prop.propertyType]}
                    <span aria-hidden="true"> · </span>
                    {PROPERTY_STATUS_LABELS[prop.status]}
                  </span>
                </div>

                <h3 className="mt-1.5 text-base font-semibold text-slate-900">{prop.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {prop.location}, {prop.city}
                  {prop.bhk > 0 ? ` · ${prop.bhk} BHK` : ''}
                  {` · ${prop.areaSqFt.toLocaleString('en-IN')} sq ft`}
                </p>

                <p className="mt-2.5 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                  {prop.description}
                </p>

                <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-slate-100">
                  <div>
                    <div className="text-base font-mono font-semibold tabular-nums text-slate-900">
                      {formatPriceINR(prop.priceLakhs)}
                    </div>
                    <div className="text-[11px] text-slate-500">{prop.possession}</div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {prop.listingUrl && (
                      <a
                        href={prop.listingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${prop.title} link`}
                        className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    {isAuthenticated && prop.status !== 'sold' && (
                      <button
                        type="button"
                        onClick={() => openEditModal(prop)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                    {isAuthenticated && (
                      confirmDeleteId === prop.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteProperty(prop.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(prop.id)}
                          aria-label={`Delete ${prop.title}`}
                          className="p-2 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Property</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4 text-right">BHK</th>
                <th className="py-3 px-4 text-right">Area (sq ft)</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((prop) => (
                <tr key={prop.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                    {prop.code}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {prop.title}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {PROPERTY_TYPE_LABELS[prop.propertyType]}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {prop.location}, {prop.city}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {prop.bhk > 0 ? prop.bhk : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {prop.areaSqFt.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatPriceINR(prop.priceLakhs)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {isAuthenticated && prop.status !== 'sold' ? (
                      <select
                        value={prop.status}
                        onChange={(e) =>
                          onUpdateStatus(prop.id, e.target.value as PropertyStatus)
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                      >
                        <option value="available">Available</option>
                        <option value="reserved">Reserved</option>
                        <option value="sold">Sold</option>
                      </select>
                    ) : (
                      <span className="text-xs text-slate-600">
                        {PROPERTY_STATUS_LABELS[prop.status]}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {isAuthenticated && prop.status !== 'sold' && (
                      <button
                        type="button"
                        onClick={() => openEditModal(prop)}
                        className="text-xs font-medium text-[#0F5132] hover:underline mr-3 cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                    {isAuthenticated && (
                      <button
                        type="button"
                        onClick={() => onDeleteProperty(prop.id)}
                        className="text-xs text-slate-500 hover:text-red-700 cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Property Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-xl border border-slate-200">
            <div className="sticky top-0 bg-white flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Property Listing' : 'Add Property Listing'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Code</label>
                  <input
                    required
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Title</label>
                  <input
                    required
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Aurelia Sky Residency"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                  <select
                    value={form.propertyType}
                    onChange={(e) => {
                      const nextType = e.target.value as PropertyType;
                      setForm({
                        ...form,
                        propertyType: nextType,
                        imageUrl: PROPERTY_IMAGES[nextType],
                        bhk: nextType === 'land' ? 0 : form.bhk || 3,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  >
                    <option value="flat">Flat</option>
                    <option value="row_house">Row House</option>
                    <option value="bungalow">Bungalow</option>
                    <option value="land">Land</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Location</label>
                  <input
                    required
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Vesu, Pal, Bopal..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">City</label>
                  <input
                    required
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">BHK</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    disabled={form.propertyType === 'land'}
                    value={form.propertyType === 'land' ? 0 : form.bhk}
                    onChange={(e) => setForm({ ...form, bhk: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums disabled:bg-slate-50 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Price (Lakhs)
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    step="any"
                    value={form.priceLakhs}
                    onChange={(e) => setForm({ ...form, priceLakhs: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Area (sq ft)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.areaSqFt}
                    onChange={(e) => setForm({ ...form, areaSqFt: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Possession</label>
                  <input
                    type="text"
                    value={form.possession}
                    onChange={(e) => setForm({ ...form, possession: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  English description
                </label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Gujarati description (optional, used in Gujarati WhatsApp summaries)
                </label>
                <textarea
                  rows={2}
                  value={form.descriptionGu}
                  onChange={(e) => setForm({ ...form, descriptionGu: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-gujarati focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Shareable listing URL
                  </label>
                  <input
                    type="url"
                    value={form.listingUrl}
                    onChange={(e) => setForm({ ...form, listingUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Highlights (comma separated)
                  </label>
                  <input
                    type="text"
                    value={form.highlightsText}
                    onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                    placeholder="Corner plot, RERA approved, Clubhouse"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
