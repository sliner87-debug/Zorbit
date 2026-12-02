import React from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SERVICE_GROUPS, THEME_PRESETS } from '../data/services';
import {
  LayoutDensity,
  ServiceGroupId,
  ThemeId,
  TransitionStyle,
  UserPreferences,
} from '../types';

interface ThemeDrawerProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  isSignedIn: boolean;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
}

const TRANSITION_OPTIONS: { id: TransitionStyle; label: string; desc: string }[] = [
  {
    id: 'fluid-slide',
    label: 'Fluid Slide',
    desc: 'Directional horizontal glide between hub views',
  },
  {
    id: 'focus-scale',
    label: 'Focus Scale',
    desc: 'Subtle tactile depth zoom on view switches',
  },
  {
    id: 'crisp-fade',
    label: 'Crisp Fade',
    desc: 'Immediate minimal opacity crossfade',
  },
];

const DENSITY_OPTIONS: { id: LayoutDensity; label: string; desc: string }[] = [
  { id: 'comfort', label: 'Comfort Cards', desc: 'Generous touch spacing with service hints' },
  { id: 'compact', label: 'Compact Grid', desc: 'Higher density for rapid thumb launching' },
];

export const ThemeDrawer: React.FC<ThemeDrawerProps> = ({
  open,
  onClose,
  preferences,
  isSignedIn,
  onUpdatePreferences,
}) => {
  const normalizedGroupOrder: ServiceGroupId[] = [
    ...(preferences.activeGroupOrder || []),
    ...SERVICE_GROUPS.map((g) => g.id).filter(
      (id) => !(preferences.activeGroupOrder || []).includes(id)
    ),
  ];

  const hiddenGroups = preferences.hiddenGroupIds || [];

  const moveGroup = (index: number, direction: -1 | 1) => {
    const nextOrder = [...normalizedGroupOrder];
    const target = index + direction;
    if (target < 0 || target >= nextOrder.length) return;
    [nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]];
    onUpdatePreferences({ activeGroupOrder: nextOrder });
  };

  const toggleGroupVisibility = (groupId: ServiceGroupId) => {
    const isHidden = hiddenGroups.includes(groupId);
    const nextHidden = isHidden
      ? hiddenGroups.filter((id) => id !== groupId)
      : [...hiddenGroups, groupId];
    // Prevent hiding every single group
    if (nextHidden.length >= SERVICE_GROUPS.length) return;
    onUpdatePreferences({ hiddenGroupIds: nextHidden });
  };

  const getGroupLabel = (id: ServiceGroupId) =>
    SERVICE_GROUPS.find((g) => g.id === id)?.label ?? id;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full md:max-w-md max-h-[88vh] md:max-h-full overflow-y-auto rounded-t-3xl md:rounded-none md:rounded-l-3xl border-t md:border-t-0 md:border-l orbit-surface p-6 flex flex-col gap-6 shadow-2xl"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto md:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight">
                  Dashboard Personalization
                </h2>
                <p className="text-xs orbit-muted mt-1">
                  {isSignedIn
                    ? 'Synced automatically across all your signed-in devices'
                    : 'Saved locally · Sign in with Google to sync across devices'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] rounded-xl border orbit-elevated flex items-center justify-center"
                aria-label="Close personalization drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Theme Selection */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Dashboard Theme</h3>
              <div className="grid grid-cols-2 gap-3">
                {THEME_PRESETS.map((theme) => {
                  const selected = preferences.themeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ themeId: theme.id as ThemeId })}
                      className={`text-left p-3.5 rounded-2xl border transition-transform active:scale-[0.98] min-h-[72px] ${
                        selected ? 'ring-2 ring-offset-1' : 'hover:opacity-90'
                      }`}
                      style={{
                        backgroundColor: theme.surfaceBg,
                        borderColor: selected ? theme.accentHex : theme.borderColor,
                        color: theme.textPrimary,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{theme.name}</span>
                        {selected ? (
                          <Check className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
                        ) : (
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: theme.accentHex }}
                          />
                        )}
                      </div>
                      <p className="text-[11px] mt-1.5" style={{ color: theme.textSecondary }}>
                        {theme.mode === 'dark' ? 'Dark canvas' : 'Light canvas'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Navigation Transition Style */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Navigation Transition</h3>
              <div className="space-y-2">
                {TRANSITION_OPTIONS.map((opt) => {
                  const active = preferences.transitionStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ transitionStyle: opt.id })}
                      className={`w-full text-left px-4 py-3 rounded-xl border min-h-[52px] transition-colors flex items-center justify-between gap-3 ${
                        active ? 'orbit-elevated font-medium' : 'orbit-surface'
                      }`}
                      style={{
                        borderColor: active ? 'var(--orbit-accent)' : 'var(--orbit-border)',
                      }}
                    >
                      <div>
                        <div className="text-sm font-medium">{opt.label}</div>
                        <div className="text-xs orbit-muted">{opt.desc}</div>
                      </div>
                      {active && <Check className="w-4 h-4 orbit-accent-text shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Layout Density */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Hub Density</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {DENSITY_OPTIONS.map((opt) => {
                  const active = preferences.density === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ density: opt.id })}
                      className={`text-left p-3.5 rounded-xl border min-h-[60px] ${
                        active ? 'orbit-elevated' : 'orbit-surface'
                      }`}
                      style={{
                        borderColor: active ? 'var(--orbit-accent)' : 'var(--orbit-border)',
                      }}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] orbit-muted mt-0.5 leading-snug">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Service Group Ordering & Visibility Toggles */}
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Service Sections & Visibility</h3>
                <p className="text-xs orbit-muted mt-0.5">
                  Reorder sections or toggle optional groups like Cloud & Developer or Everyday & Smart Home
                </p>
              </div>
              <div className="divide-y rounded-2xl border overflow-hidden orbit-surface" style={{ borderColor: 'var(--orbit-border)' }}>
                {normalizedGroupOrder.map((groupId, idx) => {
                  const isHidden = hiddenGroups.includes(groupId);
                  return (
                    <div
                      key={groupId}
                      className={`flex items-center justify-between px-3.5 py-2.5 min-h-[48px] gap-2 ${
                        isHidden ? 'opacity-55' : ''
                      }`}
                    >
                      <span className="text-xs sm:text-sm font-medium truncate">
                        {idx + 1}. {getGroupLabel(groupId)}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleGroupVisibility(groupId)}
                          className="min-w-[36px] min-h-[36px] rounded-lg border orbit-elevated flex items-center justify-center"
                          aria-label={
                            isHidden
                              ? `Show ${getGroupLabel(groupId)}`
                              : `Hide ${getGroupLabel(groupId)}`
                          }
                          title={isHidden ? 'Show section' : 'Hide section'}
                        >
                          {isHidden ? (
                            <EyeOff className="w-3.5 h-3.5 orbit-muted" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 orbit-accent-text" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveGroup(idx, -1)}
                          className="min-w-[36px] min-h-[36px] rounded-lg border orbit-elevated flex items-center justify-center disabled:opacity-30"
                          aria-label={`Move ${getGroupLabel(groupId)} up`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === normalizedGroupOrder.length - 1}
                          onClick={() => moveGroup(idx, 1)}
                          className="min-w-[36px] min-h-[36px] rounded-lg border orbit-elevated flex items-center justify-center disabled:opacity-30"
                          aria-label={`Move ${getGroupLabel(groupId)} down`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
