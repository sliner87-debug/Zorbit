import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Command,
  FilePlus2,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { GOOGLE_SERVICES, INSTANT_NEW_ACTIONS } from '../data/services';
import {
  CustomServiceShortcut,
  GoogleServiceItem,
  NavTabId,
  OfflineDocServiceType,
} from '../types';
import { ServiceIcon } from './ServiceIcon';

interface CommandBarModalProps {
  open: boolean;
  onClose: () => void;
  customServices: CustomServiceShortcut[];
  onNavigateTab: (tab: NavTabId) => void;
  onTrackServiceLaunch: (serviceId: string) => void;
  onQuickSaveOfflineNote: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
}

export const CommandBarModal: React.FC<CommandBarModalProps> = ({
  open,
  onClose,
  customServices,
  onNavigateTab,
  onTrackServiceLaunch,
  onQuickSaveOfflineNote,
}) => {
  const [mode, setMode] = useState<'launch' | 'note'>('launch');
  const [query, setQuery] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const allServices = useMemo<GoogleServiceItem[]>(() => {
    const customMapped: GoogleServiceItem[] = customServices.map((c) => ({
      id: c.id,
      name: c.name,
      shortDesc: 'Custom synced shortcut',
      group: c.group,
      url: c.url,
      accentHex: '#475569',
      iconKey: 'link',
      repurposeHint: 'Custom workflow link',
    }));
    return [...GOOGLE_SERVICES, ...customMapped];
  }, [customServices]);

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INSTANT_NEW_ACTIONS;
    return INSTANT_NEW_ACTIONS.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.shortDesc.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allServices.slice(0, 8);
    return allServices
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.shortDesc.toLowerCase().includes(q) ||
          s.group.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [allServices, query]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    setSavingNote(true);
    try {
      await onQuickSaveOfflineNote({
        title: (noteTitle.trim() || 'Quick Offline Capture').slice(0, 160),
        content: noteBody.trim().slice(0, 50000) || noteTitle.trim(),
        serviceType: 'keep',
        category: 'Quick Capture',
        offlinePinned: true,
      });
      setNoteSaved(true);
      setNoteTitle('');
      setNoteBody('');
      setTimeout(() => {
        setNoteSaved(false);
        setMode('launch');
        onClose();
      }, 900);
    } finally {
      setSavingNote(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-start justify-center sm:pt-16 bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full sm:max-w-2xl max-h-[88vh] overflow-hidden rounded-t-3xl sm:rounded-2xl border orbit-surface shadow-2xl flex flex-col">
        {/* Top Bar */}
        <div
          className="p-4 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--orbit-border)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('launch')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border ${
                mode === 'launch' ? 'orbit-accent-bg border-transparent' : 'orbit-elevated'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Instant .new & Launch
            </button>
            <button
              type="button"
              onClick={() => setMode('note')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border ${
                mode === 'note' ? 'orbit-accent-bg border-transparent' : 'orbit-elevated'
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Quick Offline Note
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-xl border orbit-elevated flex items-center justify-center"
            aria-label="Close command bar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'launch' ? (
          <>
            <div className="p-3.5 border-b" style={{ borderColor: 'var(--orbit-border)' }}>
              <div className="relative">
                <Search className="w-4 h-4 orbit-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Jump to any Google service or type docs.new, meet.new, colab..."
                  className="w-full min-h-[44px] pl-10 pr-16 rounded-xl border text-sm orbit-surface focus:outline-none focus:ring-2"
                  style={{ borderColor: 'var(--orbit-border)' }}
                />
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono orbit-muted absolute right-3 top-1/2 -translate-y-1/2">
                  <Command className="w-3 h-3" />K
                </span>
              </div>
            </div>

            <div className="overflow-y-auto p-4 space-y-5">
              {/* Instant .new Creators */}
              {filteredActions.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold orbit-muted">
                    Instant .new Creators · One-Tap Launch
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {filteredActions.map((action) => (
                      <a
                        key={action.id}
                        href={action.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          onTrackServiceLaunch(action.serviceId);
                          onClose();
                        }}
                        className="p-3 rounded-xl border orbit-elevated hover:opacity-90 flex items-center gap-2.5 min-h-[56px]"
                      >
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${action.accentHex}1A`,
                            color: action.accentHex,
                          }}
                        >
                          <ServiceIcon iconKey={action.iconKey} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{action.label}</div>
                          <div className="text-[11px] orbit-muted truncate">{action.shortDesc}</div>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Hub Navigation */}
              {!query.trim() && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold orbit-muted">Orbit Workspaces</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'vault', label: 'Offline Vault' },
                        { id: 'workflows', label: 'ML Workflows' },
                        { id: 'team', label: 'Team Room' },
                        { id: 'maps', label: 'Google Maps' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab(item.id);
                          onClose();
                        }}
                        className="min-h-[42px] px-3 py-2 rounded-xl border orbit-surface hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5 orbit-accent-text" />
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Matching Services */}
              <div className="space-y-2">
                <div className="text-xs font-semibold orbit-muted">
                  {query.trim() ? 'Matching Google Services' : 'Quick Jump Services'}
                </div>
                <div className="divide-y rounded-xl border overflow-hidden orbit-surface" style={{ borderColor: 'var(--orbit-border)' }}>
                  {filteredServices.map((service) => (
                    <div
                      key={service.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${service.accentHex}1A`,
                            color: service.accentHex,
                          }}
                        >
                          <ServiceIcon iconKey={service.iconKey} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{service.name}</div>
                          <div className="text-[11px] orbit-muted truncate">{service.shortDesc}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {service.inAppTab && (
                          <button
                            type="button"
                            onClick={() => {
                              onTrackServiceLaunch(service.id);
                              onNavigateTab(service.inAppTab!);
                              onClose();
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg orbit-accent-bg text-[11px] font-semibold"
                          >
                            Open
                          </button>
                        )}
                        <a
                          href={service.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            onTrackServiceLaunch(service.id);
                            onClose();
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border orbit-elevated text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          Launch
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                  {filteredServices.length === 0 && (
                    <div className="p-6 text-center text-xs orbit-muted">
                      No matching services found. Switch to Quick Offline Note to jot something down.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <form onSubmit={handleSaveNote} className="p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold">Capture directly to Offline Vault</h3>
              <p className="text-xs orbit-muted">
                Saved immediately to local storage and synced with your account—always readable without signal.
              </p>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                autoFocus
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title (e.g., Flight gate, confirmation code, meeting takeaway)"
                maxLength={160}
                className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm orbit-surface"
                style={{ borderColor: 'var(--orbit-border)' }}
              />
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={5}
                maxLength={50000}
                placeholder="Write your note, checklist, or address..."
                className="w-full p-3.5 rounded-xl border text-sm orbit-surface font-mono"
                style={{ borderColor: 'var(--orbit-border)' }}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold orbit-elevated"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNote || (!noteTitle.trim() && !noteBody.trim())}
                className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold orbit-accent-bg inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {noteSaved ? <Check className="w-4 h-4" /> : <FilePlus2 className="w-4 h-4" />}
                {noteSaved ? 'Pinned Offline' : savingNote ? 'Saving...' : 'Save to Offline Vault'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
