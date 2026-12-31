import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Building2,
  CalendarClock,
  LogOut,
  Menu,
  Mic,
  Users,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  createClientWithReminder,
  createProperty,
  createReminder,
  removeClient,
  removeProperty,
  removeReminder,
  seedStarterProperties,
  subscribeClients,
  subscribeProperties,
  subscribeReminders,
  updateClientStage,
  updateClientWhatsAppAndMatches,
  updatePropertyDetails,
  updatePropertyStatus,
  updateReminderSchedule,
  updateReminderStatus,
} from './lib/crmService';
import { buildPreviewProperties } from './data/sampleProperties';
import { IntakeWorkspace } from './components/IntakeWorkspace';
import { ClientsView } from './components/ClientsView';
import { PropertiesView } from './components/PropertiesView';
import { RemindersView } from './components/RemindersView';
import {
  type ClientRecord,
  type NavTab,
  type PropertyRecord,
  type ReminderRecord,
  getTodayIsoDate,
} from './types/crm';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Mic }[] = [
  { id: 'intake', label: 'Intake', icon: Mic },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'properties', label: 'Properties', icon: Building2 },
  { id: 'reminders', label: 'Reminders', icon: CalendarClock },
];

const PAGE_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  intake: {
    title: 'AI Lead Intake',
    subtitle: 'Extract client requirements, schedule reminders, and draft WhatsApp summaries',
  },
  clients: {
    title: 'Clients',
    subtitle: 'Saved leads, mapped requirements, pipeline stages, and WhatsApp history',
  },
  properties: {
    title: 'Property Inventory',
    subtitle: 'Manage pr369 flats, row houses, bungalows, and land listings',
  },
  reminders: {
    title: 'Follow-up Reminders',
    subtitle: 'Scheduled calls and site visits generated from client conversations',
  },
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('intake');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [previewProperties] = useState<PropertyRecord[]>(() => buildPreviewProperties());

  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const notify = (msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3600);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) {
      setProperties([]);
      setClients([]);
      setReminders([]);
      return;
    }

    const onErr = (err: unknown) => {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toLowerCase().includes('quota')) {
        notify('Daily Firestore quota reached. Quota resets at midnight Pacific.', 'error');
      } else {
        notify('Unable to sync with database. Please refresh or check permissions.', 'error');
      }
    };

    const unsubProps = subscribeProperties(uid, setProperties, onErr);
    const unsubClients = subscribeClients(uid, setClients, onErr);
    const unsubReminders = subscribeReminders(uid, setReminders, onErr);

    return () => {
      unsubProps();
      unsubClients();
      unsubReminders();
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      notify('Signed in to pr369 CRM.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        notify('Google sign-in failed. Please try again.', 'error');
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      notify('Signed out.', 'success');
    } catch {
      notify('Could not sign out.', 'error');
    }
  };

  const effectiveProperties = uid ? properties : previewProperties;
  const todayIso = getTodayIsoDate();
  const pendingDueCount = reminders.filter(
    (r) => r.status === 'pending' && r.dueDate <= todayIso
  ).length;

  const pageMeta = PAGE_TITLES[activeTab];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-100">
          <div className="text-xl font-display font-bold tracking-tight text-slate-900 whitespace-nowrap">
            pr369
          </div>
          <p className="mt-0.5 text-xs text-slate-500">Real Estate CRM</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon
                    className={`w-4 h-4 ${active ? 'text-[#0F5132]' : 'text-slate-400'}`}
                  />
                  {item.label}
                </span>
                {item.id === 'reminders' && uid && pendingDueCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-amber-700 font-semibold">
                    {pendingDueCount}
                  </span>
                )}
                {item.id === 'clients' && uid && clients.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {clients.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 text-xs text-slate-500">
          {uid ? (
            <div className="space-y-3">
              <div className="truncate font-medium text-slate-700" title={user?.email || ''}>
                {user?.displayName || user?.email}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="leading-relaxed">
                Previewing starter listings. Sign in to save clients and reminders.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full px-3 py-2 text-xs font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 h-full bg-white flex flex-col border-r border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <span className="text-lg font-display font-bold tracking-tight text-slate-900">
                pr369
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100">
              {uid ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleSignIn();
                  }}
                  className="w-full px-3 py-2 text-xs font-medium text-white bg-[#0F5132] rounded-lg"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden text-base font-display font-bold text-slate-900 whitespace-nowrap shrink-0">
              pr369
            </span>
            <h1 className="hidden sm:block text-base font-semibold text-slate-900 truncate">
              {pageMeta.title}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!uid && authReady && (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
            {uid && activeTab !== 'intake' && (
              <button
                type="button"
                onClick={() => setActiveTab('intake')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Intake
              </button>
            )}
            {uid && activeTab === 'intake' && (
              <button
                type="button"
                onClick={() => setActiveTab('properties')}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Manage Inventory ({properties.length})
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 sm:hidden">{pageMeta.title}</h2>
              <p className="text-sm text-slate-500">{pageMeta.subtitle}</p>
            </div>
            {uid && activeTab === 'intake' && properties.length === 0 && (
              <button
                type="button"
                onClick={async () => {
                  await seedStarterProperties(uid);
                  notify('Loaded 8 starter pr369 properties into your database.', 'success');
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-[#0F5132] bg-[#ECFDF5] rounded-lg hover:bg-[#D1FAE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load 8 Sample Properties
              </button>
            )}
          </div>

          {activeTab === 'intake' && (
            <IntakeWorkspace
              properties={effectiveProperties}
              isAuthenticated={Boolean(uid)}
              onRequestSignIn={handleSignIn}
              onNotify={notify}
              onSaveLead={async ({ client, reminder }) => {
                if (!uid) return false;
                try {
                  await createClientWithReminder(uid, client, reminder);
                  notify(
                    reminder
                      ? 'Client lead and follow-up reminder saved to pr369 CRM.'
                      : 'Client lead saved to pr369 CRM.',
                    'success'
                  );
                  return true;
                } catch {
                  notify('Could not save lead. Please check permissions and try again.', 'error');
                  return false;
                }
              }}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsView
              clients={clients}
              properties={effectiveProperties}
              isAuthenticated={Boolean(uid)}
              onRequestSignIn={handleSignIn}
              onGoToIntake={() => setActiveTab('intake')}
              onNotify={notify}
              onUpdateStage={async (id, stage) => {
                await updateClientStage(id, stage);
                notify('Client stage updated.', 'success');
              }}
              onUpdateWhatsApp={async (id, payload) => {
                await updateClientWhatsAppAndMatches(id, payload);
              }}
              onCreateReminder={async (payload) => {
                if (!uid) return;
                await createReminder(uid, payload);
                notify('Follow-up reminder scheduled.', 'success');
              }}
              onDeleteClient={async (id) => {
                await removeClient(id);
                notify('Client deleted.', 'success');
              }}
            />
          )}

          {activeTab === 'properties' && (
            <PropertiesView
              properties={effectiveProperties}
              isAuthenticated={Boolean(uid)}
              onRequestSignIn={handleSignIn}
              onSeedCatalog={async () => {
                if (!uid) return;
                const count = await seedStarterProperties(uid);
                notify(`Added ${count} sample properties to pr369 catalog.`, 'success');
              }}
              onCreateProperty={async (input) => {
                if (!uid) return;
                await createProperty(uid, input);
                notify('Property added to catalog.', 'success');
              }}
              onUpdateProperty={async (id, input) => {
                await updatePropertyDetails(id, input);
                notify('Property updated.', 'success');
              }}
              onUpdateStatus={async (id, status) => {
                await updatePropertyStatus(id, status);
                notify('Listing status updated.', 'success');
              }}
              onDeleteProperty={async (id) => {
                await removeProperty(id);
                notify('Property removed.', 'success');
              }}
            />
          )}

          {activeTab === 'reminders' && (
            <RemindersView
              reminders={reminders}
              clients={clients}
              isAuthenticated={Boolean(uid)}
              onRequestSignIn={handleSignIn}
              onComplete={async (id) => {
                await updateReminderStatus(id, 'completed');
                notify('Reminder marked complete.', 'success');
              }}
              onReschedule={async (id, payload) => {
                await updateReminderSchedule(id, payload);
                notify('Reminder rescheduled.', 'success');
              }}
              onDelete={async (id) => {
                await removeReminder(id);
                notify('Reminder deleted.', 'success');
              }}
            />
          )}
        </main>
      </div>

      {/* Transient Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border text-sm font-medium shadow-sm ${
            toast.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
