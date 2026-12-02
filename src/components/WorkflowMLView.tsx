import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  FilePlus2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { GOOGLE_SERVICES } from '../data/services';
import {
  OfflineDocServiceType,
  RepurposeAlert,
  WorkflowSuggestion,
} from '../types';

interface WorkflowMLViewProps {
  alerts: RepurposeAlert[];
  workflows: WorkflowSuggestion[];
  isLoading: boolean;
  error: string | null;
  lastScannedIso: string | null;
  focusPrompt: string;
  onChangeFocusPrompt: (val: string) => void;
  onRunScan: (customPrompt?: string) => void;
  onSaveTemplateToVault: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
  onSendTemplateToTeam: (title: string, content: string) => void;
}

export const WorkflowMLView: React.FC<WorkflowMLViewProps> = ({
  alerts,
  workflows,
  isLoading,
  error,
  lastScannedIso,
  focusPrompt,
  onChangeFocusPrompt,
  onRunScan,
  onSaveTemplateToVault,
  onSendTemplateToTeam,
}) => {
  const [appliedAlertIds, setAppliedAlertIds] = useState<string[]>([]);

  const resolveServiceUrl = (serviceId: string) => {
    const found = GOOGLE_SERVICES.find(
      (s) => s.id.toLowerCase() === serviceId.toLowerCase() || s.name.toLowerCase().includes(serviceId.toLowerCase())
    );
    return found?.url ?? 'https://workspace.google.com';
  };

  const mapServiceType = (serviceId: string): OfflineDocServiceType => {
    const lower = serviceId.toLowerCase();
    if (lower.includes('sheet')) return 'sheets';
    if (lower.includes('slide')) return 'slides';
    if (lower.includes('keep')) return 'keep';
    if (lower.includes('notebook')) return 'notebooklm';
    if (lower.includes('map')) return 'maps-itinerary';
    return 'docs';
  };

  const handleApplyToVault = async (alert: RepurposeAlert) => {
    await onSaveTemplateToVault({
      title: alert.templateTitle.slice(0, 160),
      content: alert.templateBody.slice(0, 50000),
      serviceType: mapServiceType(alert.targetServiceId),
      category: 'Repurposed',
      offlinePinned: true,
    });
    setAppliedAlertIds((prev) => (prev.includes(alert.id) ? prev : [...prev, alert.id]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRunScan(focusPrompt);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Workflow Intelligence & Cross-Use Alerts
          </h1>
          <p className="text-sm orbit-muted">
            Detects when your documents, notes, or locations can be repurposed across Google services
            {lastScannedIso ? ` · Last scanned ${new Date(lastScannedIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => onRunScan()}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold orbit-accent-bg hover:opacity-90 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          {isLoading ? 'Analyzing Hub...' : 'Scan My Hub'}
        </button>
      </div>

      {/* Interactive Focus Query Bar */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border p-4 sm:p-5 orbit-surface flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={focusPrompt}
          onChange={(e) => onChangeFocusPrompt(e.target.value)}
          placeholder="Describe a project, file, or habit to optimize (e.g. 'Turn my travel brief and interview notes into an executive pitch')..."
          className="flex-1 min-h-[44px] px-4 rounded-xl border text-sm orbit-surface focus:outline-none focus:ring-2"
          style={{ borderColor: 'var(--orbit-border)' }}
        />
        <button
          type="submit"
          disabled={isLoading}
          className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold orbit-accent-bg hover:opacity-90 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          Suggest Workflows
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <p className="leading-snug break-words">{error}</p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onRunScan(focusPrompt)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-amber-400/70 dark:border-amber-600/70 bg-white/80 dark:bg-amber-900/40 text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Try Again
          </button>
        </div>
      )}

      {/* Section 1: Repurpose Alerts */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b pb-3" style={{ borderColor: 'var(--orbit-border)' }}>
          <h2 className="font-display text-lg font-bold">
            01. Could Be Used For Something Else
          </h2>
          <span className="text-xs orbit-muted font-mono-tabular">
            {alerts.length} active alerts
          </span>
        </div>

        {isLoading && alerts.length === 0 ? (
          <div className="rounded-2xl border p-10 orbit-surface flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin orbit-accent-text" />
            <p className="text-sm font-medium">
              Scanning your offline vault, workspaces, and pinned Google apps...
            </p>
          </div>
        ) : alerts.length === 0 ? (
          <div className="rounded-2xl border p-8 orbit-surface text-center space-y-3">
            <p className="text-sm font-semibold">Ready to analyze your Google ecosystem</p>
            <p className="text-xs orbit-muted max-w-md mx-auto">
              Run a scan to identify documents, itineraries, and team notes that can immediately power Slides decks, NotebookLM briefings, Calendar blocks, or Maps routes.
            </p>
            <button
              type="button"
              onClick={() => onRunScan()}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold orbit-accent-bg inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Run First Scan
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {alerts.map((alert) => {
              const isApplied = appliedAlertIds.includes(alert.id);
              return (
                <article
                  key={alert.id}
                  className="rounded-2xl border p-5 orbit-surface flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="text-xs orbit-muted flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[var(--orbit-text)]">
                        {alert.sourceService}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span className="font-semibold orbit-accent-text">
                        {alert.targetServiceName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.impactSummary}</span>
                    </div>

                    <h3 className="font-display text-base font-bold leading-snug">
                      {alert.headline}
                    </h3>

                    <p className="text-sm orbit-muted leading-relaxed">
                      {alert.reason}
                    </p>

                    <div className="text-xs orbit-muted pt-1">
                      Source: <span className="font-medium text-[var(--orbit-text)]">{alert.sourceAsset}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--orbit-border)' }}>
                    <button
                      type="button"
                      onClick={() => void handleApplyToVault(alert)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold orbit-accent-bg hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {isApplied ? <Check className="w-3.5 h-3.5" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                      {isApplied ? 'Saved to Offline Vault' : alert.actionLabel || 'Save to Vault'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSendTemplateToTeam(alert.templateTitle, alert.templateBody)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Push to Team
                    </button>

                    <a
                      href={resolveServiceUrl(alert.targetServiceId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-2 text-xs font-medium orbit-muted hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 ml-auto"
                    >
                      Open {alert.targetServiceName}
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Smarter Multi-Service Workflows */}
      {workflows.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b pb-3" style={{ borderColor: 'var(--orbit-border)' }}>
            <h2 className="font-display text-lg font-bold">
              02. Suggested Multi-Service Workflows
            </h2>
            <span className="text-xs orbit-muted font-mono-tabular">
              {workflows.length} blueprints
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {workflows.map((wf) => (
              <article
                key={wf.id}
                className="rounded-2xl border p-5 orbit-surface flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="text-xs orbit-muted font-mono-tabular">
                    Estimated savings · {wf.estimatedTimeSaved}
                  </div>
                  <h3 className="font-display text-base font-bold leading-snug">{wf.title}</h3>
                  <p className="text-xs orbit-muted leading-relaxed">{wf.summary}</p>

                  <ol className="space-y-2.5 pt-2">
                    {wf.steps.map((step, i) => (
                      <li key={`${wf.id}-${i}`} className="flex items-start gap-2.5 text-xs">
                        <span className="font-mono-tabular font-semibold orbit-accent-text shrink-0">
                          0{i + 1}.
                        </span>
                        <div>
                          <a
                            href={resolveServiceUrl(step.serviceId)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold hover:underline"
                          >
                            {step.serviceName}
                          </a>
                          <p className="orbit-muted mt-0.5 leading-snug">{step.instruction}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void onSaveTemplateToVault({
                      title: `Workflow: ${wf.title}`.slice(0, 160),
                      content: `# ${wf.title}\n\n${wf.summary}\n\n## Steps\n${wf.steps
                        .map((s, idx) => `${idx + 1}. **${s.serviceName}**: ${s.instruction}`)
                        .join('\n')}`,
                      serviceType: 'docs',
                      category: 'Workflow',
                      offlinePinned: true,
                    })
                  }
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90"
                >
                  Save Blueprint to Offline Vault
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
