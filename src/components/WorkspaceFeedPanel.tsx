import React, { useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  HardDrive,
  HardDriveDownload,
  Loader2,
  Mail,
  RefreshCw,
  Video,
} from 'lucide-react';
import {
  OfflineDocServiceType,
  WorkspaceCalendarEvent,
  WorkspaceDriveFile,
  WorkspaceFeedData,
  WorkspaceGmailThread,
} from '../types';

interface WorkspaceFeedPanelProps {
  isConnected: boolean;
  isSigningIn: boolean;
  isLoading: boolean;
  feed: WorkspaceFeedData | null;
  error: string | null;
  onConnectGoogle: () => void;
  onRefresh: () => void;
  onPinToOfflineVault: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
}

type FeedTab = 'calendar' | 'gmail' | 'drive' | 'tasks';

function formatEventTime(ev: WorkspaceCalendarEvent): string {
  if (!ev.startIso) return 'Scheduled';
  const d = new Date(ev.startIso);
  if (Number.isNaN(d.getTime())) return ev.startIso;
  if (ev.isAllDay) {
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }
  return d.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDriveMime(mimeType: string): string {
  if (mimeType.includes('document')) return 'Google Doc';
  if (mimeType.includes('spreadsheet')) return 'Google Sheet';
  if (mimeType.includes('presentation')) return 'Google Slides';
  if (mimeType.includes('folder')) return 'Drive Folder';
  if (mimeType.includes('pdf')) return 'PDF';
  return 'Drive File';
}

export const WorkspaceFeedPanel: React.FC<WorkspaceFeedPanelProps> = ({
  isConnected,
  isSigningIn,
  isLoading,
  feed,
  error,
  onConnectGoogle,
  onRefresh,
  onPinToOfflineVault,
}) => {
  const [activeTab, setActiveTab] = useState<FeedTab>('calendar');
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const markSaved = (id: string) => {
    setSavedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleSaveEventOffline = async (ev: WorkspaceCalendarEvent) => {
    await onPinToOfflineVault({
      title: `Agenda: ${ev.summary}`.slice(0, 160),
      content: `# ${ev.summary}\n\n- Time: ${formatEventTime(ev)}${
        ev.location ? `\n- Location: ${ev.location}` : ''
      }${ev.hangoutLink ? `\n- Meet Link: ${ev.hangoutLink}` : ''}\n\n## Prep Notes\n- `,
      serviceType: 'docs',
      category: 'Calendar',
      offlinePinned: true,
    });
    markSaved(ev.id);
  };

  const handleSaveEmailOffline = async (mail: WorkspaceGmailThread) => {
    await onPinToOfflineVault({
      title: `Email: ${mail.subject}`.slice(0, 160),
      content: `# ${mail.subject}\n\n- From: ${mail.from}\n- Date: ${mail.date}\n- Thread: ${mail.url}\n\n## Summary\n${mail.snippet}`,
      serviceType: 'keep',
      category: 'Gmail',
      offlinePinned: true,
    });
    markSaved(mail.id);
  };

  const handleSaveFileOffline = async (file: WorkspaceDriveFile) => {
    const type: OfflineDocServiceType = file.mimeType.includes('spreadsheet')
      ? 'sheets'
      : file.mimeType.includes('presentation')
      ? 'slides'
      : 'docs';
    await onPinToOfflineVault({
      title: file.name.slice(0, 160),
      content: `# ${file.name}\n\n- Type: ${formatDriveMime(file.mimeType)}\n- Modified: ${
        file.modifiedTime ? new Date(file.modifiedTime).toLocaleString() : 'Recent'
      }\n- Drive Link: ${file.webViewLink}\n\n## Offline Reference Notes\nAdd key takeaways here for offline access.`,
      serviceType: type,
      category: 'Drive',
      offlinePinned: true,
    });
    markSaved(file.id);
  };

  if (!isConnected) {
    return (
      <section className="rounded-2xl border p-5 sm:p-6 orbit-surface flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium orbit-muted">
            Live Google Workspace Feed · Gmail · Calendar · Drive · Tasks
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold tracking-tight">
            Pull your live agenda, inbox, recent Drive files, and tasks right into Orbit
          </h2>
          <p className="text-xs orbit-muted leading-relaxed">
            Connect your Google account to preview upcoming meetings, unread threads, recent documents, and open tasks—and pin any item to your Offline Vault in one tap.
          </p>
        </div>

        <button
          type="button"
          disabled={isSigningIn}
          onClick={onConnectGoogle}
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs inline-flex items-center justify-center gap-3 text-sm font-medium whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            className="w-5 h-5 shrink-0 block"
            aria-hidden="true"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
          <span>{isSigningIn ? 'Connecting...' : 'Sign in with Google'}</span>
        </button>
      </section>
    );
  }

  const tabs: { id: FeedTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'calendar', label: 'Calendar', count: feed?.events.length ?? 0, icon: Calendar },
    { id: 'gmail', label: 'Gmail', count: feed?.emails.length ?? 0, icon: Mail },
    { id: 'drive', label: 'Drive', count: feed?.files.length ?? 0, icon: HardDrive },
    { id: 'tasks', label: 'Tasks', count: feed?.tasks.length ?? 0, icon: CheckSquare },
  ];

  return (
    <section className="rounded-2xl border p-4 sm:p-5 orbit-surface space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight">
            Live Workspace Feed
          </h2>
          <p className="text-xs orbit-muted">
            {feed?.fetchedAtIso
              ? `Synced ${new Date(feed.fetchedAtIso).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })} · Pin any item for offline access`
              : 'Loading your Calendar, Gmail, Drive, and Tasks...'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'orbit-accent-bg border-transparent' : 'orbit-elevated'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  <span className="font-mono-tabular opacity-80">{tab.count}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            className="min-w-[38px] min-h-[38px] rounded-xl border orbit-elevated flex items-center justify-center shrink-0 disabled:opacity-50"
            aria-label="Refresh Workspace feed"
            title="Refresh live feed"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={onConnectGoogle}
            className="underline font-semibold whitespace-nowrap shrink-0"
          >
            Reconnect
          </button>
        </div>
      )}

      {isLoading && !feed ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs orbit-muted">
          <Loader2 className="w-4 h-4 animate-spin orbit-accent-text" />
          Fetching your Google Workspace stream...
        </div>
      ) : (
        <>
          {/* Calendar Tab */}
          {activeTab === 'calendar' && (
            <div className="space-y-2">
              {feed?.errors.calendar && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{feed.errors.calendar}</p>
              )}
              {feed?.events.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {feed.events.map((ev) => {
                    const isSaved = savedIds.includes(ev.id);
                    return (
                      <div
                        key={ev.id}
                        className="rounded-xl border p-3.5 orbit-elevated flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-[11px] font-mono-tabular orbit-accent-text font-semibold">
                            {formatEventTime(ev)}
                          </div>
                          <div className="text-sm font-semibold leading-snug line-clamp-2">
                            {ev.summary}
                          </div>
                          {ev.location && (
                            <p className="text-xs orbit-muted truncate">{ev.location}</p>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            {ev.hangoutLink && (
                              <a
                                href={ev.hangoutLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg orbit-accent-bg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Video className="w-3 h-3" />
                                Meet
                              </a>
                            )}
                            {ev.htmlLink && (
                              <a
                                href={ev.htmlLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[34px] px-2 py-1 text-[11px] font-medium orbit-muted hover:underline inline-flex items-center gap-1"
                              >
                                Open
                                <ArrowUpRight className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleSaveEventOffline(ev)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border orbit-surface text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            {isSaved ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <HardDriveDownload className="w-3 h-3" />
                            )}
                            {isSaved ? 'Pinned' : 'Pin Offline'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs orbit-muted py-4 text-center">
                  No upcoming events found on your primary Google Calendar.
                </p>
              )}
            </div>
          )}

          {/* Gmail Tab */}
          {activeTab === 'gmail' && (
            <div className="space-y-2">
              {feed?.errors.gmail && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{feed.errors.gmail}</p>
              )}
              {feed?.emails.length ? (
                <div className="divide-y rounded-xl border overflow-hidden orbit-elevated" style={{ borderColor: 'var(--orbit-border)' }}>
                  {feed.emails.map((mail) => {
                    const isSaved = savedIds.includes(mail.id);
                    return (
                      <div
                        key={mail.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs orbit-muted flex items-center gap-2">
                            <span className={mail.unread ? 'font-bold text-[var(--orbit-text)]' : 'font-medium'}>
                              {mail.from}
                            </span>
                            {mail.unread && (
                              <span className="text-[11px] font-semibold orbit-accent-text">
                                · Unread
                              </span>
                            )}
                          </div>
                          <a
                            href={mail.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-sm font-semibold hover:underline truncate"
                          >
                            {mail.subject}
                          </a>
                          <p className="text-xs orbit-muted line-clamp-1">{mail.snippet}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleSaveEmailOffline(mail)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border orbit-surface text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            {isSaved ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <HardDriveDownload className="w-3.5 h-3.5" />
                            )}
                            {isSaved ? 'Saved' : 'Pin Offline'}
                          </button>
                          <a
                            href={mail.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border orbit-surface text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            Gmail
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs orbit-muted py-4 text-center">
                  No recent inbox threads returned from Gmail.
                </p>
              )}
            </div>
          )}

          {/* Drive Tab */}
          {activeTab === 'drive' && (
            <div className="space-y-2">
              {feed?.errors.drive && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{feed.errors.drive}</p>
              )}
              {feed?.files.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {feed.files.map((file) => {
                    const isSaved = savedIds.includes(file.id);
                    return (
                      <div
                        key={file.id}
                        className="rounded-xl border p-3.5 orbit-elevated flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 orbit-accent-text shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{file.name}</div>
                            <div className="text-[11px] orbit-muted">
                              {formatDriveMime(file.mimeType)} ·{' '}
                              {file.modifiedTime
                                ? new Date(file.modifiedTime).toLocaleDateString()
                                : 'Recent'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border orbit-surface text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            Open in Drive
                            <ArrowUpRight className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleSaveFileOffline(file)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border orbit-surface text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            {isSaved ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <HardDriveDownload className="w-3 h-3" />
                            )}
                            {isSaved ? 'Pinned' : 'Save Ref'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs orbit-muted py-4 text-center">
                  No recent Google Drive files available.
                </p>
              )}
            </div>
          )}

          {/* Tasks Tab */}
          {activeTab === 'tasks' && (
            <div className="space-y-2">
              {feed?.errors.tasks && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{feed.errors.tasks}</p>
              )}
              {feed?.tasks.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {feed.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-xl border p-3.5 orbit-elevated flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold leading-snug">{task.title}</div>
                        <div className="text-[11px] orbit-muted">
                          {task.listTitle}
                          {task.due ? ` · Due ${new Date(task.due).toLocaleDateString()}` : ''}
                        </div>
                        {task.notes && (
                          <p className="text-xs orbit-muted line-clamp-2 pt-0.5">{task.notes}</p>
                        )}
                      </div>
                      <a
                        href="https://tasks.google.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border orbit-surface text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
                      >
                        Tasks
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs orbit-muted py-4 text-center">
                  All caught up — no open Google Tasks found.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};
