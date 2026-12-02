import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Command,
  Compass,
  EyeOff,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CONTEXT_MODES,
  GOOGLE_SERVICES,
  HABIT_DISCOVERY_RULES,
  SERVICE_GROUPS,
} from '../data/services';
import {
  ContextModeId,
  CustomServiceShortcut,
  GoogleServiceItem,
  NavTabId,
  OfflineDocServiceType,
  RepurposeAlert,
  ServiceGroupId,
  UserPreferences,
  WorkspaceFeedData,
} from '../types';
import { ServiceIcon } from './ServiceIcon';
import { WorkspaceFeedPanel } from './WorkspaceFeedPanel';

interface ServiceHubViewProps {
  preferences: UserPreferences;
  offlineDocCount: number;
  activeAlerts: RepurposeAlert[];
  workspaceConnected: boolean;
  workspaceSigningIn: boolean;
  workspaceLoading: boolean;
  workspaceFeed: WorkspaceFeedData | null;
  workspaceError: string | null;
  onConnectWorkspace: () => void;
  onRefreshWorkspace: () => void;
  onPinWorkspaceToVault: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
  onTogglePin: (serviceId: string) => void;
  onAddCustomService: (shortcut: CustomServiceShortcut) => void;
  onRemoveCustomService: (id: string) => void;
  onSelectContextMode: (modeId: ContextModeId) => void;
  onTrackServiceLaunch: (serviceId: string) => void;
  onNavigateTab: (tab: NavTabId) => void;
  onOpenThemeDrawer: () => void;
  onOpenCommandBar: () => void;
  onRunQuickScan: () => void;
}

const LS_DISMISSED_NUDGES_KEY = 'orbit_dismissed_habit_nudges_v1';

function loadDismissedNudges(): string[] {
  try {
    const raw = localStorage.getItem(LS_DISMISSED_NUDGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const ServiceHubView: React.FC<ServiceHubViewProps> = ({
  preferences,
  offlineDocCount,
  activeAlerts,
  workspaceConnected,
  workspaceSigningIn,
  workspaceLoading,
  workspaceFeed,
  workspaceError,
  onConnectWorkspace,
  onRefreshWorkspace,
  onPinWorkspaceToVault,
  onTogglePin,
  onAddCustomService,
  onRemoveCustomService,
  onSelectContextMode,
  onTrackServiceLaunch,
  onNavigateTab,
  onOpenThemeDrawer,
  onOpenCommandBar,
  onRunQuickScan,
}) => {
  const [selectedGroup, setSelectedGroup] = useState<'all' | ServiceGroupId>('all');
  const [labsSubsectionFilter, setLabsSubsectionFilter] = useState<'all' | 'labs' | 'hidden-gems'>('all');
  const [query, setQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newGroup, setNewGroup] = useState<ServiceGroupId>('productivity');
  const [formError, setFormError] = useState('');
  const [dismissedNudges, setDismissedNudges] = useState<string[]>(() => loadDismissedNudges());

  const handleDismissNudge = (ruleId: string) => {
    setDismissedNudges((prev) => {
      const next = prev.includes(ruleId) ? prev : [...prev, ruleId];
      try {
        localStorage.setItem(LS_DISMISSED_NUDGES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const allServices: GoogleServiceItem[] = useMemo(() => {
    const customMapped: GoogleServiceItem[] = preferences.customServices.map((c) => ({
      id: c.id,
      name: c.name,
      shortDesc: 'Custom synced shortcut',
      group: c.group,
      url: c.url,
      accentHex: '#475569',
      iconKey: 'link',
      repurposeHint: 'Custom workflow link synced across devices',
    }));
    return [...GOOGLE_SERVICES, ...customMapped];
  }, [preferences.customServices]);

  const pinnedServices = useMemo(
    () =>
      preferences.pinnedServiceIds
        .map((id) => allServices.find((s) => s.id === id))
        .filter((s): s is GoogleServiceItem => Boolean(s)),
    [preferences.pinnedServiceIds, allServices]
  );

  const hiddenGroupSet = useMemo(
    () => new Set<ServiceGroupId>(preferences.hiddenGroupIds || []),
    [preferences.hiddenGroupIds]
  );

  const orderedVisibleGroups = useMemo(() => {
    const savedOrder = preferences.activeGroupOrder?.length ? preferences.activeGroupOrder : [];
    const mergedOrder: ServiceGroupId[] = [
      ...savedOrder,
      ...SERVICE_GROUPS.map((g) => g.id).filter((id) => !savedOrder.includes(id)),
    ];
    return mergedOrder
      .filter((id) => !hiddenGroupSet.has(id))
      .map((id) => SERVICE_GROUPS.find((g) => g.id === id))
      .filter((g): g is (typeof SERVICE_GROUPS)[number] => Boolean(g));
  }, [preferences.activeGroupOrder, hiddenGroupSet]);

  const effectiveSelectedGroup = useMemo(() => {
    if (selectedGroup === 'all') return 'all';
    return hiddenGroupSet.has(selectedGroup) ? 'all' : selectedGroup;
  }, [selectedGroup, hiddenGroupSet]);

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allServices.filter((service) => {
      if (hiddenGroupSet.has(service.group) && !q) return false;
      if (effectiveSelectedGroup !== 'all' && service.group !== effectiveSelectedGroup) return false;
      if (!q) return true;
      return (
        service.name.toLowerCase().includes(q) ||
        service.shortDesc.toLowerCase().includes(q) ||
        service.repurposeHint.toLowerCase().includes(q) ||
        (service.subsection === 'hidden-gems' &&
          'hidden gems under-the-radar under the radar secret unadvertised quiet'.includes(q)) ||
        (service.group === 'labs' && 'google labs experiments'.includes(q)) ||
        (service.group === 'cloud-dev' && 'cloud developer firebase analytics looker'.includes(q)) ||
        (service.group === 'everyday' && 'smart home travel flights wallet translate news'.includes(q))
      );
    });
  }, [allServices, hiddenGroupSet, effectiveSelectedGroup, query]);

  // Smart Usage Habits & Discovery Nudges calculation
  const usageCounts = preferences.serviceUsageCounts || {};

  const topUsedServices = useMemo(() => {
    return Object.entries(usageCounts)
      .filter(([, count]) => typeof count === 'number' && count > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, count]) => ({
        service: allServices.find((s) => s.id === id),
        count,
      }))
      .filter((entry): entry is { service: GoogleServiceItem; count: number } => Boolean(entry.service));
  }, [usageCounts, allServices]);

  const totalLaunches = useMemo(
    () =>
      Object.values(usageCounts).reduce(
        (sum, val) => sum + (typeof val === 'number' && val > 0 ? val : 0),
        0
      ),
    [usageCounts]
  );

  const habitNudges = useMemo(() => {
    const scored = HABIT_DISCOVERY_RULES.filter((rule) => !dismissedNudges.includes(rule.id))
      .map((rule) => {
        const recService = allServices.find((s) => s.id === rule.recommendedServiceId);
        if (!recService) return null;
        const alreadyHeavy = (usageCounts[rule.recommendedServiceId] ?? 0) >= 3;
        if (alreadyHeavy) return null;

        const habitScore = rule.triggerServiceIds.reduce(
          (sum, id) => sum + (usageCounts[id] ?? 0),
          0
        );
        const pinBonus = rule.triggerServiceIds.reduce(
          (sum, id) => sum + (preferences.pinnedServiceIds.includes(id) ? 1 : 0),
          0
        );
        return {
          rule,
          recService,
          habitScore,
          totalScore: habitScore * 3 + pinBonus,
        };
      })
      .filter(
        (
          item
        ): item is {
          rule: (typeof HABIT_DISCOVERY_RULES)[number];
          recService: GoogleServiceItem;
          habitScore: number;
          totalScore: number;
        } => Boolean(item)
      )
      .sort((a, b) => b.totalScore - a.totalScore);

    return scored.slice(0, 2);
  }, [dismissedNudges, allServices, usageCounts, preferences.pinnedServiceIds]);

  const activeModeMeta = useMemo(
    () => CONTEXT_MODES.find((m) => m.id === preferences.activeModeId) ?? CONTEXT_MODES[0],
    [preferences.activeModeId]
  );

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim().slice(0, 48);
    const cleanUrl = newUrl.trim();
    if (!cleanName) {
      setFormError('Enter a service name.');
      return;
    }
    try {
      const parsed = new URL(cleanUrl.startsWith('http') ? cleanUrl : `https://${cleanUrl}`);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setFormError('Enter a valid http or https URL.');
        return;
      }
      if (preferences.customServices.length >= 10) {
        setFormError('Maximum of 10 custom shortcuts reached.');
        return;
      }
      onAddCustomService({
        id: `custom-${Date.now()}`,
        name: cleanName,
        url: parsed.toString(),
        group: newGroup,
      });
      setNewName('');
      setNewUrl('');
      setFormError('');
      setShowAddModal(false);
    } catch {
      setFormError('Enter a valid URL (for example, docs.google.com).');
    }
  };

  const isCompact = preferences.density === 'compact';
  const topAlert = activeAlerts[0];

  const gridClassName = isCompact
    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'
    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4';

  const renderServiceCard = (service: GoogleServiceItem) => {
    const isPinned = preferences.pinnedServiceIds.includes(service.id);
    const isCustom = service.id.startsWith('custom-');
    const launchCount = usageCounts[service.id] ?? 0;

    return (
      <article
        key={service.id}
        className={`rounded-2xl border orbit-surface flex flex-col justify-between transition-transform duration-150 ${
          isCompact ? 'p-3.5 gap-3' : 'p-4 sm:p-5 gap-4'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `${service.accentHex}1A`,
                color: service.accentHex,
              }}
            >
              <ServiceIcon iconKey={service.iconKey} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold truncate">{service.name}</h3>
              <p className="text-xs orbit-muted mt-0.5 line-clamp-2">{service.shortDesc}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePin(service.id)}
              className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center transition-colors ${
                isPinned ? 'orbit-accent-text orbit-elevated' : 'orbit-muted hover:opacity-80'
              }`}
              aria-label={isPinned ? `Unpin ${service.name}` : `Pin ${service.name}`}
              title={isPinned ? 'Pinned to Quick Access' : 'Pin to Quick Access'}
            >
              <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
            </button>
            {isCustom && (
              <button
                type="button"
                onClick={() => onRemoveCustomService(service.id)}
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center orbit-muted hover:text-red-500"
                aria-label={`Remove ${service.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {!isCompact && (
          <p className="text-xs orbit-muted leading-relaxed">
            {service.offlineCapable ? 'Offline capable · ' : ''}
            {service.repurposeHint}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            {service.inAppTab ? (
              <button
                type="button"
                onClick={() => {
                  onTrackServiceLaunch(service.id);
                  onNavigateTab(service.inAppTab!);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold orbit-accent-bg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                Open in Orbit
              </button>
            ) : (
              <a
                href={service.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onTrackServiceLaunch(service.id)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                Launch
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            )}

            {service.inAppTab && (
              <a
                href={service.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onTrackServiceLaunch(service.id)}
                className="min-h-[40px] px-3 py-2 text-xs font-medium orbit-muted hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Web App
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {launchCount > 0 && (
            <span className="text-[11px] font-mono-tabular orbit-muted shrink-0">
              {launchCount}×
            </span>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-7">
      {/* Top Action & Search Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Google Services Hub
          </h1>
          <p className="text-sm orbit-muted">
            {allServices.length} services across {orderedVisibleGroups.length} active groups ·{' '}
            {offlineDocCount} essential docs ready offline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none sm:w-60">
            <Search className="w-4 h-4 orbit-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find any Google service..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border text-sm orbit-surface focus:outline-none focus:ring-2"
              style={{ borderColor: 'var(--orbit-border)' }}
            />
          </div>

          <button
            type="button"
            onClick={onOpenCommandBar}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-medium orbit-surface hover:opacity-90 flex items-center gap-2 whitespace-nowrap shrink-0"
            title="Open Instant .new & Command Bar (⌘K)"
          >
            <Command className="w-4 h-4 orbit-accent-text" />
            <span>.new</span>
            <span className="hidden sm:inline text-[11px] font-mono orbit-muted">⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-medium orbit-surface hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Shortcut
          </button>

          <button
            type="button"
            onClick={onOpenThemeDrawer}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-medium orbit-elevated hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Customize
          </button>
        </div>
      </div>

      {/* One-Tap Context Modes Strip */}
      <section className="rounded-2xl border p-3.5 sm:p-4 orbit-surface space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CONTEXT_MODES.map((mode) => {
              const active = preferences.activeModeId === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectContextMode(mode.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'orbit-accent-bg border-transparent' : 'orbit-elevated hover:opacity-90'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs orbit-muted sm:text-right">{activeModeMeta.tagline}</p>
        </div>
      </section>

      {/* Live Google Workspace Feed (Gmail, Calendar, Drive & Tasks) */}
      {!query.trim() && (
        <WorkspaceFeedPanel
          isConnected={workspaceConnected}
          isSigningIn={workspaceSigningIn}
          isLoading={workspaceLoading}
          feed={workspaceFeed}
          error={workspaceError}
          onConnectGoogle={onConnectWorkspace}
          onRefresh={onRefreshWorkspace}
          onPinToOfflineVault={onPinWorkspaceToVault}
        />
      )}

      {/* Cross-Purpose ML Alert Callout */}
      {!query.trim() && (
        <section className="rounded-2xl border p-4 sm:p-5 orbit-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--orbit-accent) 14%, transparent)',
                color: 'var(--orbit-accent)',
              }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium orbit-muted">
                Workflow Intelligence · Cross-Service Opportunity
              </div>
              {topAlert ? (
                <>
                  <p className="text-sm font-semibold leading-snug">{topAlert.headline}</p>
                  <p className="text-xs orbit-muted">
                    {topAlert.sourceAsset} → {topAlert.targetServiceName} · {topAlert.impactSummary}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold leading-snug">
                    Scan your offline docs and pinned services for smarter cross-app uses
                  </p>
                  <p className="text-xs orbit-muted">
                    Detect when notes, briefs, or itineraries can be repurposed into Slides, NotebookLM, Google Labs, or Maps routes.
                  </p>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (topAlert) {
                onNavigateTab('workflows');
              } else {
                onRunQuickScan();
              }
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium orbit-accent-bg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            {topAlert ? 'Review Alerts' : 'Scan Workflows'}
          </button>
        </section>
      )}

      {/* Pinned Quick-Access Dock */}
      {pinnedServices.length > 0 && !query.trim() && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Quick Access</h2>
            <span className="text-xs orbit-muted font-mono-tabular">
              {pinnedServices.length} / 12 pinned
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {pinnedServices.map((service) => {
              const inner = (
                <>
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${service.accentHex}1A`,
                      color: service.accentHex,
                    }}
                  >
                    <ServiceIcon iconKey={service.iconKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{service.name}</div>
                    <div className="text-xs orbit-muted truncate">
                      {service.inAppTab ? 'Open in hub' : 'Launch app'}
                    </div>
                  </div>
                </>
              );

              return service.inAppTab ? (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => {
                    onTrackServiceLaunch(service.id);
                    onNavigateTab(service.inAppTab!);
                  }}
                  className="text-left p-3.5 rounded-2xl border orbit-surface hover:opacity-95 active:scale-[0.98] transition-transform flex items-center gap-3 min-h-[68px]"
                >
                  {inner}
                </button>
              ) : (
                <a
                  key={service.id}
                  href={service.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onTrackServiceLaunch(service.id)}
                  className="text-left p-3.5 rounded-2xl border orbit-surface hover:opacity-95 active:scale-[0.98] transition-transform flex items-center gap-3 min-h-[68px]"
                >
                  {inner}
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Smart Usage Habits & Discovery Nudges */}
      {!query.trim() && habitNudges.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 orbit-accent-text" />
              <h2 className="font-display text-base font-semibold">
                Smart Usage Habits & Discovery Nudges
              </h2>
            </div>
            <p className="text-xs orbit-muted">
              {totalLaunches > 0 ? (
                <>
                  Private habit counter ·{' '}
                  <span className="font-mono-tabular">{totalLaunches}</span> launches ·{' '}
                  {topUsedServices.map((t) => `${t.service.name} (${t.count})`).join(' · ')}
                </>
              ) : (
                'Based on your pinned stack — launches adapt recommendations privately'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {habitNudges.map(({ rule, recService }) => {
              const isPinned = preferences.pinnedServiceIds.includes(recService.id);
              return (
                <article
                  key={rule.id}
                  className="rounded-2xl border p-4 orbit-surface flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${recService.accentHex}1A`,
                          color: recService.accentHex,
                        }}
                      >
                        <ServiceIcon iconKey={recService.iconKey} className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-semibold leading-snug">{rule.headline}</p>
                        <p className="text-xs orbit-muted leading-relaxed">{rule.rationale}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDismissNudge(rule.id)}
                      className="min-w-[34px] min-h-[34px] rounded-lg orbit-muted hover:opacity-80 flex items-center justify-center shrink-0"
                      aria-label="Dismiss discovery nudge"
                      title="Dismiss nudge"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] orbit-muted">
                      Suggested tool · {recService.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onTogglePin(recService.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold orbit-elevated inline-flex items-center gap-1.5"
                      >
                        <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current orbit-accent-text' : ''}`} />
                        {isPinned ? 'Pinned' : 'Pin Tool'}
                      </button>
                      <a
                        href={recService.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onTrackServiceLaunch(recService.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold orbit-accent-bg inline-flex items-center gap-1"
                      >
                        Try {recService.name}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Interactive Category Segmented Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedGroup('all')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
              effectiveSelectedGroup === 'all' ? 'orbit-accent-bg border-transparent' : 'orbit-surface'
            }`}
          >
            All Groups
          </button>
          {orderedVisibleGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setSelectedGroup(group.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                effectiveSelectedGroup === group.id ? 'orbit-accent-bg border-transparent' : 'orbit-surface'
              }`}
            >
              {group.label}
            </button>
          ))}
        </div>

        {hiddenGroupSet.size > 0 && (
          <button
            type="button"
            onClick={onOpenThemeDrawer}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border orbit-elevated text-xs orbit-muted hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
            {hiddenGroupSet.size} {hiddenGroupSet.size === 1 ? 'section' : 'sections'} hidden · Manage
          </button>
        )}
      </div>

      {/* Grouped Services Grid */}
      <div className="space-y-9">
        {(query.trim()
          ? SERVICE_GROUPS
          : orderedVisibleGroups.filter(
              (g) => effectiveSelectedGroup === 'all' || effectiveSelectedGroup === g.id
            )
        ).map((group, idx) => {
          const items = filteredServices.filter((s) => s.group === group.id);
          if (items.length === 0) return null;

          if (group.id === 'labs') {
            const labsItems = items.filter((s) => s.subsection !== 'hidden-gems');
            const hiddenGemItems = items.filter((s) => s.subsection === 'hidden-gems');
            const showLabs = labsSubsectionFilter === 'all' || labsSubsectionFilter === 'labs';
            const showHiddenGems =
              labsSubsectionFilter === 'all' || labsSubsectionFilter === 'hidden-gems';

            return (
              <section key={group.id} className="space-y-6">
                <div
                  className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b pb-3"
                  style={{ borderColor: 'var(--orbit-border)' }}
                >
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold tracking-tight">
                      0{idx + 1}. {group.label}
                    </h2>
                    <p className="text-xs orbit-muted">
                      {group.subtitle} · <span className="font-mono-tabular">{items.length}</span> tools
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setLabsSubsectionFilter('all')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        labsSubsectionFilter === 'all'
                          ? 'orbit-accent-bg border-transparent'
                          : 'orbit-surface'
                      }`}
                    >
                      All ({items.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabsSubsectionFilter('labs')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        labsSubsectionFilter === 'labs'
                          ? 'orbit-accent-bg border-transparent'
                          : 'orbit-surface'
                      }`}
                    >
                      Labs Experiments ({labsItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabsSubsectionFilter('hidden-gems')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        labsSubsectionFilter === 'hidden-gems'
                          ? 'orbit-accent-bg border-transparent'
                          : 'orbit-surface'
                      }`}
                    >
                      Under-the-Radar ({hiddenGemItems.length})
                    </button>
                  </div>
                </div>

                {/* Subsection A: Google Labs Experiments */}
                {showLabs && labsItems.length > 0 && (
                  <div className="space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                      <h3 className="font-display text-sm font-bold tracking-tight">
                        Google Labs Experiments
                      </h3>
                      <p className="text-xs orbit-muted">
                        Early AI prototypes and creative playgrounds from labs.google ·{' '}
                        <span className="font-mono-tabular">{labsItems.length}</span> experiments
                      </p>
                    </div>
                    <div className={gridClassName}>
                      {labsItems.map((service) => renderServiceCard(service))}
                    </div>
                  </div>
                )}

                {/* Subsection B: Quiet / Not Widely Advertised Google Tools */}
                {showHiddenGems && hiddenGemItems.length > 0 && (
                  <div
                    className="rounded-2xl border p-4 sm:p-5 space-y-4"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--orbit-elevated) 55%, transparent)',
                      borderColor: 'var(--orbit-border)',
                    }}
                  >
                    <div
                      className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 pb-3 border-b"
                      style={{ borderColor: 'var(--orbit-border)' }}
                    >
                      <div className="space-y-0.5">
                        <h3 className="font-display text-sm sm:text-base font-bold tracking-tight">
                          Under-the-Radar Google Tools
                        </h3>
                        <p className="text-xs orbit-muted">
                          Powerful official Google utilities that rarely get advertised in the main app menu
                        </p>
                      </div>
                      <span className="text-xs orbit-muted font-mono-tabular shrink-0">
                        {hiddenGemItems.length} quiet tools
                      </span>
                    </div>

                    <div className={gridClassName}>
                      {hiddenGemItems.map((service) => renderServiceCard(service))}
                    </div>
                  </div>
                )}
              </section>
            );
          }

          return (
            <section key={group.id} className="space-y-4">
              <div
                className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b pb-3"
                style={{ borderColor: 'var(--orbit-border)' }}
              >
                <h2 className="font-display text-lg font-bold tracking-tight">
                  0{idx + 1}. {group.label}
                </h2>
                <p className="text-xs orbit-muted">
                  {group.subtitle} · <span className="font-mono-tabular">{items.length}</span> apps
                </p>
              </div>

              <div className={gridClassName}>
                {items.map((service) => renderServiceCard(service))}
              </div>
            </section>
          );
        })}

        {filteredServices.length === 0 && (
          <div className="rounded-2xl border p-8 text-center orbit-surface space-y-2">
            <p className="text-sm font-semibold">No matching Google services</p>
            <p className="text-xs orbit-muted">
              Try another keyword or add a custom web shortcut to your hub.
            </p>
          </div>
        )}
      </div>

      {/* Add Custom Shortcut Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateCustom}
            className="w-full max-w-md rounded-2xl border p-6 orbit-surface shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Add Custom Service Shortcut</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl orbit-elevated flex items-center justify-center"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium orbit-muted mb-1">Service Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Google Colab or Cloud Console"
                  maxLength={48}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm orbit-surface"
                  style={{ borderColor: 'var(--orbit-border)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium orbit-muted mb-1">URL</label>
                <input
                  type="text"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://colab.research.google.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm orbit-surface"
                  style={{ borderColor: 'var(--orbit-border)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium orbit-muted mb-1">Service Group</label>
                <select
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value as ServiceGroupId)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm orbit-surface"
                  style={{ borderColor: 'var(--orbit-border)' }}
                >
                  {SERVICE_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              {formError && <p className="text-xs text-red-500">{formError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium orbit-elevated"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium orbit-accent-bg"
              >
                Save Shortcut
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
