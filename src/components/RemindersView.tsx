import { useState } from 'react';
import { Check, Clock, ExternalLink, Trash2 } from 'lucide-react';
import {
  type ClientRecord,
  type ReminderPriority,
  type ReminderRecord,
  buildWhatsAppUrl,
  formatFriendlyDate,
  getTodayIsoDate,
} from '../types/crm';

interface RemindersViewProps {
  reminders: ReminderRecord[];
  clients: ClientRecord[];
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
  onComplete: (id: string) => Promise<void>;
  onReschedule: (
    id: string,
    payload: { dueDate: string; dueTime: string; reason: string; priority: ReminderPriority }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type ReminderFilter = 'upcoming' | 'overdue' | 'today' | 'completed' | 'all';

export function RemindersView({
  reminders,
  clients,
  isAuthenticated,
  onRequestSignIn,
  onComplete,
  onReschedule,
  onDelete,
}: RemindersViewProps) {
  const [filter, setFilter] = useState<ReminderFilter>('upcoming');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('11:00');
  const [editReason, setEditReason] = useState('');
  const [editPriority, setEditPriority] = useState<ReminderPriority>('medium');

  const today = getTodayIsoDate();

  if (!isAuthenticated) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h3 className="text-base font-semibold text-slate-900">Sign in to view follow-up reminders</h3>
        <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
          Automated follow-up reminders generated from client interactions are synced here once you
          sign in.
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

  const overdueCount = reminders.filter((r) => r.status === 'pending' && r.dueDate < today).length;
  const todayCount = reminders.filter((r) => r.status === 'pending' && r.dueDate === today).length;

  const filtered = reminders.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'completed') return r.status === 'completed' || r.status === 'cancelled';
    if (filter === 'overdue') return r.status === 'pending' && r.dueDate < today;
    if (filter === 'today') return r.status === 'pending' && r.dueDate === today;
    return r.status === 'pending';
  });

  const startEdit = (r: ReminderRecord) => {
    setEditingId(r.id);
    setEditDate(r.dueDate);
    setEditTime(r.dueTime);
    setEditReason(r.reason);
    setEditPriority(r.priority);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          {(
            [
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'today', label: `Today (${todayCount})` },
              { id: 'overdue', label: `Overdue (${overdueCount})` },
              { id: 'completed', label: 'Completed' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">No reminders in this view</h3>
          <p className="mt-1.5 text-sm text-slate-500">
            Follow-up dates extracted from voice or text intakes appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((rem) => {
            const isOverdue = rem.status === 'pending' && rem.dueDate < today;
            const isToday = rem.status === 'pending' && rem.dueDate === today;
            const linkedClient = clients.find((c) => c.id === rem.clientId);
            const waText = linkedClient
              ? linkedClient.preferredLanguage === 'gu'
                ? linkedClient.whatsappSummaryGu || linkedClient.whatsappSummaryEn
                : linkedClient.whatsappSummaryEn || linkedClient.whatsappSummaryGu
              : `Hello ${rem.clientName}, following up from pr369 regarding: ${rem.reason}`;

            return (
              <div key={rem.id} className="p-5">
                {editingId === rem.id ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums"
                      />
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums"
                      />
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as ReminderPriority)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                      <input
                        type="text"
                        value={editReason}
                        onChange={(e) => setEditReason(e.target.value)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onReschedule(rem.id, {
                            dueDate: editDate,
                            dueTime: editTime,
                            reason: editReason,
                            priority: editPriority,
                          });
                          setEditingId(null);
                        }}
                        className="px-4 py-1.5 text-xs font-medium text-white bg-[#0F5132] rounded-md hover:bg-[#0B3D26] cursor-pointer"
                      >
                        Save Schedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {rem.clientName}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {rem.clientPhone || 'No phone'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            rem.status === 'completed'
                              ? 'text-slate-500'
                              : isOverdue
                                ? 'text-red-700'
                                : isToday
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                          }`}
                        >
                          {rem.status === 'completed'
                            ? 'Completed'
                            : isOverdue
                              ? 'Overdue'
                              : isToday
                                ? 'Due today'
                                : `${rem.priority} priority`}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{rem.reason}</p>
                      <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-500">
                        <Clock className="w-3.5 h-3.5" />
                        {formatFriendlyDate(rem.dueDate)} · {rem.dueTime}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={buildWhatsAppUrl(rem.clientPhone, waText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-[#ECFDF5] rounded-lg hover:bg-[#D1FAE5] transition-colors whitespace-nowrap"
                      >
                        WhatsApp
                        <ExternalLink className="w-3 h-3" />
                      </a>

                      {rem.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(rem)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => onComplete(rem.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Done
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onDelete(rem.id)}
                        aria-label="Delete reminder"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
