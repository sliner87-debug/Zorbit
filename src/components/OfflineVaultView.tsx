import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckSquare,
  Cloud,
  CloudOff,
  Download,
  FilePlus2,
  FolderPlus,
  HardDriveDownload,
  Luggage,
  MapPin,
  Plus,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  OfflineDocServiceType,
  OfflineDocumentItem,
  OfflinePackChecklistItem,
  OfflinePackItem,
  SavedPlaceBookmark,
  TeamWorkspaceItem,
} from '../types';

interface OfflineVaultViewProps {
  documents: OfflineDocumentItem[];
  packs: OfflinePackItem[];
  savedPlaces: SavedPlaceBookmark[];
  workspaces: TeamWorkspaceItem[];
  isOnline: boolean;
  isSignedIn: boolean;
  onCreateDoc: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
  onUpdateDoc: (
    id: string,
    patch: Partial<Pick<OfflineDocumentItem, 'title' | 'content' | 'serviceType' | 'category' | 'offlinePinned'>>
  ) => Promise<void>;
  onDeleteDoc: (id: string) => Promise<void>;
  onCreatePack: (pack: {
    title: string;
    packType: 'trip' | 'meeting' | 'project';
    notes: string;
    docIds: string[];
    placeIds: string[];
    workspaceRoomCode: string;
    checklist: OfflinePackChecklistItem[];
  }) => Promise<string>;
  onUpdatePack: (
    id: string,
    patch: Partial<
      Pick<
        OfflinePackItem,
        'title' | 'packType' | 'notes' | 'docIds' | 'placeIds' | 'workspaceRoomCode' | 'checklist'
      >
    >
  ) => Promise<void>;
  onDeletePack: (id: string) => Promise<void>;
  onScanDocForAlerts: (doc: OfflineDocumentItem) => void;
  onPromoteToWorkspace: (doc: OfflineDocumentItem) => void;
  onOpenTeamRoom: (roomCode: string) => void;
}

const SERVICE_TYPE_LABELS: Record<OfflineDocServiceType, string> = {
  docs: 'Google Docs',
  sheets: 'Google Sheets',
  slides: 'Google Slides',
  keep: 'Google Keep',
  notebooklm: 'NotebookLM Source',
  'maps-itinerary': 'Maps Itinerary',
};

const PACK_TYPE_LABELS: Record<'trip' | 'meeting' | 'project', string> = {
  trip: 'Trip Pack',
  meeting: 'Meeting Pack',
  project: 'Project Pack',
};

export const OfflineVaultView: React.FC<OfflineVaultViewProps> = ({
  documents,
  packs,
  savedPlaces,
  workspaces,
  isOnline,
  isSignedIn,
  onCreateDoc,
  onUpdateDoc,
  onDeleteDoc,
  onCreatePack,
  onUpdatePack,
  onDeletePack,
  onScanDocForAlerts,
  onPromoteToWorkspace,
  onOpenTeamRoom,
}) => {
  const [vaultSection, setVaultSection] = useState<'docs' | 'packs'>('docs');

  // --- Essential Documents State ---
  const [filterMode, setFilterMode] = useState<'all' | 'offline'>('all');
  const [selectedId, setSelectedId] = useState<string>(documents[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const visibleDocs = useMemo(() => {
    return documents.filter((d) => (filterMode === 'offline' ? d.offlinePinned : true));
  }, [documents, filterMode]);

  const activeDoc = useMemo(() => {
    return documents.find((d) => d.id === selectedId) ?? visibleDocs[0] ?? null;
  }, [documents, visibleDocs, selectedId]);

  const [draftTitle, setDraftTitle] = useState(activeDoc?.title ?? '');
  const [draftContent, setDraftContent] = useState(activeDoc?.content ?? '');
  const [draftService, setDraftService] = useState<OfflineDocServiceType>(
    activeDoc?.serviceType ?? 'docs'
  );
  const [draftCategory, setDraftCategory] = useState(activeDoc?.category ?? 'Work');

  const selectDoc = (doc: OfflineDocumentItem) => {
    setSelectedId(doc.id);
    setDraftTitle(doc.title);
    setDraftContent(doc.content);
    setDraftService(doc.serviceType);
    setDraftCategory(doc.category);
    setJustSaved(false);
  };

  useEffect(() => {
    if (activeDoc && activeDoc.id !== selectedId) {
      selectDoc(activeDoc);
    }
  }, [activeDoc?.id]);

  // --- Offline Packs State ---
  const [selectedPackId, setSelectedPackId] = useState<string>(packs[0]?.id ?? '');
  const activePack = useMemo(() => {
    return packs.find((p) => p.id === selectedPackId) ?? packs[0] ?? null;
  }, [packs, selectedPackId]);

  const [packTitle, setPackTitle] = useState(activePack?.title ?? '');
  const [packType, setPackType] = useState<'trip' | 'meeting' | 'project'>(
    activePack?.packType ?? 'trip'
  );
  const [packNotes, setPackNotes] = useState(activePack?.notes ?? '');
  const [packDocIds, setPackDocIds] = useState<string[]>(activePack?.docIds ?? []);
  const [packPlaceIds, setPackPlaceIds] = useState<string[]>(activePack?.placeIds ?? []);
  const [packRoomCode, setPackRoomCode] = useState(activePack?.workspaceRoomCode ?? '');
  const [packChecklist, setPackChecklist] = useState<OfflinePackChecklistItem[]>(
    activePack?.checklist ?? []
  );
  const [newCheckLabel, setNewCheckLabel] = useState('');
  const [savingPack, setSavingPack] = useState(false);
  const [packJustSaved, setPackJustSaved] = useState(false);

  const selectPack = (pack: OfflinePackItem) => {
    setSelectedPackId(pack.id);
    setPackTitle(pack.title);
    setPackType(pack.packType);
    setPackNotes(pack.notes);
    setPackDocIds(pack.docIds);
    setPackPlaceIds(pack.placeIds);
    setPackRoomCode(pack.workspaceRoomCode);
    setPackChecklist(pack.checklist);
    setPackJustSaved(false);
  };

  useEffect(() => {
    if (activePack && activePack.id !== selectedPackId) {
      selectPack(activePack);
    }
  }, [activePack?.id]);

  const totalOfflineBytes = useMemo(() => {
    return documents
      .filter((d) => d.offlinePinned)
      .reduce((sum, d) => sum + new Blob([d.title + d.content]).size, 0);
  }, [documents]);

  const handleNewDocument = async () => {
    const newId = await onCreateDoc({
      title: 'Untitled Essential Brief',
      content: '# Key Notes\n\n- Priority offline reference details\n- Next actions',
      serviceType: 'docs',
      category: 'Essential',
      offlinePinned: true,
    });
    setVaultSection('docs');
    setSelectedId(newId);
    setDraftTitle('Untitled Essential Brief');
    setDraftContent('# Key Notes\n\n- Priority offline reference details\n- Next actions');
    setDraftService('docs');
    setDraftCategory('Essential');
  };

  const handleSaveChanges = async () => {
    if (!activeDoc) return;
    setSaving(true);
    try {
      await onUpdateDoc(activeDoc.id, {
        title: draftTitle.trim().slice(0, 160) || 'Untitled Document',
        content: draftContent.slice(0, 50000),
        serviceType: draftService,
        category: draftCategory.trim().slice(0, 40) || 'General',
      });
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const handleNewPack = async () => {
    const defaultChecklist: OfflinePackChecklistItem[] = [
      { id: `chk_${Date.now()}_1`, label: 'Confirm essential docs are offline-pinned', done: false },
      { id: `chk_${Date.now()}_2`, label: 'Download offline area in Google Maps', done: false },
      { id: `chk_${Date.now()}_3`, label: 'Check boarding passes or meeting agenda', done: false },
    ];
    const newId = await onCreatePack({
      title: 'New Offline Trip / Meeting Pack',
      packType: 'trip',
      notes: 'Offline briefing summary, key addresses, and backup logistics.',
      docIds: documents.slice(0, 1).map((d) => d.id),
      placeIds: [],
      workspaceRoomCode: workspaces[0]?.roomCode || '',
      checklist: defaultChecklist,
    });
    setVaultSection('packs');
    setSelectedPackId(newId);
    setPackTitle('New Offline Trip / Meeting Pack');
    setPackType('trip');
    setPackNotes('Offline briefing summary, key addresses, and backup logistics.');
    setPackDocIds(documents.slice(0, 1).map((d) => d.id));
    setPackPlaceIds([]);
    setPackRoomCode(workspaces[0]?.roomCode || '');
    setPackChecklist(defaultChecklist);
  };

  const handleSavePack = async () => {
    if (!activePack) return;
    setSavingPack(true);
    try {
      await onUpdatePack(activePack.id, {
        title: packTitle.trim().slice(0, 120) || 'Untitled Offline Pack',
        packType,
        notes: packNotes.slice(0, 10000),
        docIds: packDocIds.slice(0, 20),
        placeIds: packPlaceIds.slice(0, 20),
        workspaceRoomCode: packRoomCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24),
        checklist: packChecklist.slice(0, 25),
      });
      setPackJustSaved(true);
      setTimeout(() => setPackJustSaved(false), 1800);
    } finally {
      setSavingPack(false);
    }
  };

  const togglePackDoc = (docId: string) => {
    setPackDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId].slice(0, 20)
    );
  };

  const togglePackPlace = (placeBookmarkId: string) => {
    setPackPlaceIds((prev) =>
      prev.includes(placeBookmarkId)
        ? prev.filter((id) => id !== placeBookmarkId)
        : [...prev, placeBookmarkId].slice(0, 20)
    );
  };

  const toggleChecklistItem = (itemId: string) => {
    setPackChecklist((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item))
    );
  };

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCheckLabel.trim().slice(0, 120);
    if (!clean || packChecklist.length >= 25) return;
    setPackChecklist((prev) => [
      ...prev,
      { id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, label: clean, done: false },
    ]);
    setNewCheckLabel('');
  };

  const removeChecklistItem = (itemId: string) => {
    setPackChecklist((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleExportPackMarkdown = () => {
    if (!activePack) return;
    const bundledDocs = documents.filter((d) => packDocIds.includes(d.id));
    const bundledPlaces = savedPlaces.filter((p) => packPlaceIds.includes(p.id));
    const lines: string[] = [
      `# ${packTitle || activePack.title}`,
      `Type: ${PACK_TYPE_LABELS[packType]}`,
      `Exported: ${new Date().toLocaleString()}`,
      packRoomCode ? `Team Room Code: ${packRoomCode}` : '',
      '',
      '## Offline Notes',
      packNotes || 'No summary notes.',
      '',
      '## Offline Readiness Checklist',
      ...(packChecklist.length
        ? packChecklist.map((c) => `- [${c.done ? 'x' : ' '}] ${c.label}`)
        : ['- No checklist items']),
      '',
      '## Saved Google Maps Places',
      ...(bundledPlaces.length
        ? bundledPlaces.map((p) => `- ${p.label} (Place ID: ${p.placeId})`)
        : ['- None bundled']),
      '',
      '## Bundled Essential Documents',
      ...(bundledDocs.length
        ? bundledDocs.flatMap((d) => [
            '',
            `### ${d.title} (${SERVICE_TYPE_LABELS[d.serviceType]} · ${d.category})`,
            d.content,
            '---',
          ])
        : ['- No documents bundled']),
    ].filter((line) => line !== undefined);

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeFile = (packTitle || 'orbit-offline-pack')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `${safeFile || 'orbit-offline-pack'}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Offline Document Vault
          </h1>
          <p className="text-sm orbit-muted">
            {documents.filter((d) => d.offlinePinned).length} essential documents pinned locally ·{' '}
            {packs.length} offline {packs.length === 1 ? 'pack' : 'packs'} ·{' '}
            <span className="font-mono-tabular">{formatBytes(totalOfflineBytes)}</span> cached ·{' '}
            {isOnline ? (isSignedIn ? 'Cloud sync active' : 'Local offline cache') : 'Offline mode active'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleNewDocument()}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium orbit-accent-bg hover:opacity-90 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            New Essential Doc
          </button>

          <button
            type="button"
            onClick={() => void handleNewPack()}
            className="min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium orbit-surface hover:opacity-90 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-4 h-4 orbit-accent-text" />
            New Offline Pack
          </button>
        </div>
      </div>

      {/* Section Switcher: Essential Docs vs Offline Packs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl border orbit-elevated">
          <button
            type="button"
            onClick={() => setVaultSection('docs')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              vaultSection === 'docs' ? 'orbit-surface shadow-xs' : 'orbit-muted'
            }`}
          >
            Essential Docs ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setVaultSection('packs')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              vaultSection === 'packs' ? 'orbit-surface shadow-xs' : 'orbit-muted'
            }`}
          >
            <Luggage className="w-3.5 h-3.5" />
            Trip & Meeting Packs ({packs.length})
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs orbit-muted">
          {isOnline ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4 text-amber-500" />}
          <span>
            {isOnline
              ? 'Firestore local cache + instant browser persistence enabled'
              : 'Working offline — edits will sync automatically when reconnected'}
          </span>
        </div>
      </div>

      {vaultSection === 'docs' ? (
        <>
          {/* Filter Bar */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'all' ? 'orbit-accent-bg border-transparent' : 'orbit-surface'
              }`}
            >
              All Documents ({documents.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('offline')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'offline' ? 'orbit-accent-bg border-transparent' : 'orbit-surface'
              }`}
            >
              Offline Pinned ({documents.filter((d) => d.offlinePinned).length})
            </button>
          </div>

          {/* Split Workspace: Document List + Editor */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Document List */}
            <div
              className="lg:col-span-4 rounded-2xl border orbit-surface overflow-hidden divide-y"
              style={{ borderColor: 'var(--orbit-border)' }}
            >
              {visibleDocs.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => selectDoc(doc)}
                    className={`w-full text-left p-4 transition-colors flex flex-col gap-1.5 min-h-[76px] ${
                      isSelected ? 'orbit-elevated' : 'hover:opacity-90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold truncate">{doc.title}</span>
                      {doc.offlinePinned && (
                        <HardDriveDownload
                          className="w-4 h-4 orbit-accent-text shrink-0"
                          aria-label="Prioritized for offline access"
                        />
                      )}
                    </div>
                    <div className="text-xs orbit-muted flex items-center gap-1.5 truncate">
                      <span>{SERVICE_TYPE_LABELS[doc.serviceType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {formatBytes(new Blob([doc.title + doc.content]).size)}
                      </span>
                    </div>
                  </button>
                );
              })}

              {visibleDocs.length === 0 && (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-medium">No documents in this view</p>
                  <p className="text-xs orbit-muted">
                    Create an essential brief or toggle offline priority on any document.
                  </p>
                </div>
              )}
            </div>

            {/* Document Editor */}
            <div className="lg:col-span-8 rounded-2xl border orbit-surface p-5 sm:p-6 space-y-4">
              {activeDoc ? (
                <>
                  <div
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b"
                    style={{ borderColor: 'var(--orbit-border)' }}
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      maxLength={160}
                      aria-label="Document title"
                      className="font-display text-lg font-bold bg-transparent focus:outline-none flex-1 min-w-0"
                    />

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateDoc(activeDoc.id, { offlinePinned: !activeDoc.offlinePinned })
                        }
                        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                          activeDoc.offlinePinned ? 'orbit-accent-bg border-transparent' : 'orbit-elevated'
                        }`}
                      >
                        <HardDriveDownload className="w-3.5 h-3.5" />
                        {activeDoc.offlinePinned ? 'Offline Priority On' : 'Pin Offline'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void onDeleteDoc(activeDoc.id)}
                        className="min-w-[40px] min-h-[40px] rounded-xl border orbit-elevated flex items-center justify-center hover:text-red-500"
                        aria-label="Delete document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs orbit-muted mb-1">Google Service Format</label>
                      <select
                        value={draftService}
                        onChange={(e) => setDraftService(e.target.value as OfflineDocServiceType)}
                        className="w-full min-h-[42px] px-3 rounded-xl border text-sm orbit-surface"
                        style={{ borderColor: 'var(--orbit-border)' }}
                      >
                        {(Object.keys(SERVICE_TYPE_LABELS) as OfflineDocServiceType[]).map((key) => (
                          <option key={key} value={key}>
                            {SERVICE_TYPE_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs orbit-muted mb-1">Category</label>
                      <input
                        type="text"
                        value={draftCategory}
                        onChange={(e) => setDraftCategory(e.target.value)}
                        maxLength={40}
                        className="w-full min-h-[42px] px-3 rounded-xl border text-sm orbit-surface"
                        style={{ borderColor: 'var(--orbit-border)' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs orbit-muted mb-1">
                      Document Body (Cached locally for immediate offline access)
                    </label>
                    <textarea
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      rows={11}
                      maxLength={50000}
                      className="w-full p-4 rounded-xl border text-sm leading-relaxed orbit-surface focus:outline-none focus:ring-2 font-mono"
                      style={{ borderColor: 'var(--orbit-border)' }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onScanDocForAlerts({
                            ...activeDoc,
                            title: draftTitle,
                            content: draftContent,
                            serviceType: draftService,
                            category: draftCategory,
                          })
                        }
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5 orbit-accent-text" />
                        Check Cross-Use Alerts
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onPromoteToWorkspace({
                            ...activeDoc,
                            title: draftTitle,
                            content: draftContent,
                            serviceType: draftService,
                            category: draftCategory,
                          })
                        }
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Collaborate in Team Room
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveChanges()}
                      className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold orbit-accent-bg hover:opacity-90 flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {justSaved ? <Check className="w-4 h-4" /> : null}
                      {saving ? 'Saving...' : justSaved ? 'Saved & Cached' : 'Save Changes'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-16 text-center space-y-2">
                  <p className="text-sm font-semibold">Select or create an essential document</p>
                  <p className="text-xs orbit-muted">
                    Everything saved here stays readable offline and syncs across your devices.
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* Offline Trip & Meeting Packs Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Pack List */}
          <div
            className="lg:col-span-4 rounded-2xl border orbit-surface overflow-hidden divide-y"
            style={{ borderColor: 'var(--orbit-border)' }}
          >
            {packs.map((pack) => {
              const isSelected = activePack?.id === pack.id;
              const doneCount = pack.checklist.filter((c) => c.done).length;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => selectPack(pack)}
                  className={`w-full text-left p-4 transition-colors flex flex-col gap-1.5 min-h-[80px] ${
                    isSelected ? 'orbit-elevated' : 'hover:opacity-90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold truncate">{pack.title}</span>
                    {pack.packType === 'trip' ? (
                      <Luggage className="w-4 h-4 orbit-accent-text shrink-0" />
                    ) : (
                      <Briefcase className="w-4 h-4 orbit-accent-text shrink-0" />
                    )}
                  </div>
                  <div className="text-xs orbit-muted flex items-center gap-1.5 truncate">
                    <span>{PACK_TYPE_LABELS[pack.packType]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {pack.docIds.length} docs
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {doneCount}/{pack.checklist.length} ready
                    </span>
                  </div>
                </button>
              );
            })}

            {packs.length === 0 && (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium">No Offline Packs yet</p>
                <p className="text-xs orbit-muted">
                  Bundle docs, saved Google Maps places, and a pre-flight or meeting checklist into one offline dossier.
                </p>
              </div>
            )}
          </div>

          {/* Pack Editor & Readiness Dashboard */}
          <div className="lg:col-span-8 rounded-2xl border orbit-surface p-5 sm:p-6 space-y-5">
            {activePack ? (
              <>
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b"
                  style={{ borderColor: 'var(--orbit-border)' }}
                >
                  <input
                    type="text"
                    value={packTitle}
                    onChange={(e) => setPackTitle(e.target.value)}
                    maxLength={120}
                    aria-label="Offline pack title"
                    className="font-display text-lg font-bold bg-transparent focus:outline-none flex-1 min-w-0"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportPackMarkdown}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 orbit-accent-text" />
                      Export Dossier (.md)
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeletePack(activePack.id)}
                      className="min-w-[40px] min-h-[40px] rounded-xl border orbit-elevated flex items-center justify-center hover:text-red-500"
                      aria-label="Delete pack"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs orbit-muted mb-1">Pack Type</label>
                    <select
                      value={packType}
                      onChange={(e) => setPackType(e.target.value as 'trip' | 'meeting' | 'project')}
                      className="w-full min-h-[42px] px-3 rounded-xl border text-sm orbit-surface"
                      style={{ borderColor: 'var(--orbit-border)' }}
                    >
                      <option value="trip">Trip Pack</option>
                      <option value="meeting">Meeting Pack</option>
                      <option value="project">Project Pack</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs orbit-muted mb-1">Linked Team Room Code</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={packRoomCode}
                        onChange={(e) => setPackRoomCode(e.target.value.toUpperCase())}
                        placeholder="e.g., ORBIT-TEAM"
                        maxLength={24}
                        className="w-full min-h-[42px] px-3 rounded-xl border text-sm font-mono orbit-surface"
                        style={{ borderColor: 'var(--orbit-border)' }}
                      />
                      {packRoomCode.trim() && (
                        <button
                          type="button"
                          onClick={() => onOpenTeamRoom(packRoomCode.trim())}
                          className="min-h-[42px] px-3 rounded-xl border orbit-elevated text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Open
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs orbit-muted mb-1">
                    Summary Notes & Backup Logistics
                  </label>
                  <textarea
                    value={packNotes}
                    onChange={(e) => setPackNotes(e.target.value)}
                    rows={3}
                    maxLength={10000}
                    className="w-full p-3.5 rounded-xl border text-sm orbit-surface"
                    style={{ borderColor: 'var(--orbit-border)' }}
                  />
                </div>

                {/* Interactive Offline Readiness Checklist */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Offline Readiness Checklist</span>
                    <span className="text-xs font-mono-tabular orbit-muted">
                      {packChecklist.filter((c) => c.done).length} / {packChecklist.length} ready
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {packChecklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border orbit-elevated"
                      >
                        <button
                          type="button"
                          onClick={() => toggleChecklistItem(item.id)}
                          className="flex items-center gap-2.5 text-left flex-1 min-w-0 min-h-[32px]"
                        >
                          {item.done ? (
                            <CheckSquare className="w-4 h-4 orbit-accent-text shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 orbit-muted shrink-0" />
                          )}
                          <span
                            className={`text-xs leading-snug ${
                              item.done ? 'line-through orbit-muted' : 'font-medium'
                            }`}
                          >
                            {item.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeChecklistItem(item.id)}
                          className="min-w-[30px] min-h-[30px] rounded-lg orbit-muted hover:text-red-500 flex items-center justify-center shrink-0"
                          aria-label={`Remove ${item.label}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddChecklistItem} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCheckLabel}
                      onChange={(e) => setNewCheckLabel(e.target.value)}
                      placeholder="Add readiness step (e.g., Download presentation PDF)..."
                      maxLength={120}
                      className="flex-1 min-h-[40px] px-3 rounded-xl border text-xs orbit-surface"
                      style={{ borderColor: 'var(--orbit-border)' }}
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-xl border orbit-elevated text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </form>
                </div>

                {/* Bundle Essential Documents & Saved Places */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold">
                      Bundled Essential Docs ({packDocIds.length})
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {documents.map((doc) => {
                        const checked = packDocIds.includes(doc.id);
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => togglePackDoc(doc.id)}
                            className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center gap-2.5 min-h-[40px] transition-colors ${
                              checked ? 'orbit-elevated font-semibold' : 'orbit-surface orbit-muted'
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 orbit-accent-text shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 shrink-0" />
                            )}
                            <span className="truncate flex-1">{doc.title}</span>
                          </button>
                        );
                      })}
                      {documents.length === 0 && (
                        <p className="text-xs orbit-muted">No documents in Vault yet.</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold">
                      Bundled Maps Places ({packPlaceIds.length})
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {savedPlaces.map((place) => {
                        const checked = packPlaceIds.includes(place.id);
                        return (
                          <button
                            key={place.id}
                            type="button"
                            onClick={() => togglePackPlace(place.id)}
                            className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center gap-2.5 min-h-[40px] transition-colors ${
                              checked ? 'orbit-elevated font-semibold' : 'orbit-surface orbit-muted'
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 orbit-accent-text shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 shrink-0" />
                            )}
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate flex-1">{place.label}</span>
                          </button>
                        );
                      })}
                      {savedPlaces.length === 0 && (
                        <p className="text-xs orbit-muted leading-relaxed">
                          Bookmark places in the Maps tab to bundle them into this offline pack.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end pt-2">
                  <button
                    type="button"
                    disabled={savingPack}
                    onClick={() => void handleSavePack()}
                    className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold orbit-accent-bg hover:opacity-90 inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {packJustSaved ? <Check className="w-4 h-4" /> : null}
                    {savingPack ? 'Saving...' : packJustSaved ? 'Pack Saved & Cached' : 'Save Offline Pack'}
                  </button>
                </div>
              </>
            ) : (
              <div className="py-16 text-center space-y-2">
                <p className="text-sm font-semibold">Select or create an Offline Pack</p>
                <p className="text-xs orbit-muted">
                  Group your offline docs, saved Google Maps locations, and readiness checklist for flights or client meetings.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
