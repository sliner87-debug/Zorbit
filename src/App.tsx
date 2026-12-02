import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CloudOff,
  HardDriveDownload,
  LayoutGrid,
  LogOut,
  MapPin,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  db,
  handleFirestoreError,
  hasFirestoreDatabase,
  isFirestoreUnavailableError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  subscribeWorkspaceAuth,
} from './lib/firebase';
import {
  fetchFullWorkspaceFeed,
  WorkspaceAuthExpiredError,
} from './lib/workspaceApi';
import {
  CONTEXT_MODES,
  DEFAULT_PREFERENCES,
  SERVICE_GROUPS,
  STARTER_OFFLINE_DOCUMENTS,
  STARTER_OFFLINE_PACKS,
  THEME_PRESETS,
} from './data/services';
import {
  ContextModeId,
  CustomServiceShortcut,
  NavTabId,
  OfflineDocServiceType,
  OfflineDocumentItem,
  OfflinePackChecklistItem,
  OfflinePackItem,
  RepurposeAlert,
  SavedPlaceBookmark,
  ServiceGroupId,
  TeamWorkspaceItem,
  UserPreferences,
  WorkflowSuggestion,
  WorkspaceFeedData,
} from './types';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ThemeDrawer } from './components/ThemeDrawer';
import { CommandBarModal } from './components/CommandBarModal';
import { ServiceHubView } from './components/ServiceHubView';
import { OfflineVaultView } from './components/OfflineVaultView';
import { WorkflowMLView } from './components/WorkflowMLView';
import { TeamWorkspaceView } from './components/TeamWorkspaceView';
import { MapsHubView } from './components/MapsHubView';

const LS_PREFS_KEY = 'orbit_user_preferences_v1';
const LS_DOCS_KEY = 'orbit_offline_documents_v1';
const LS_PLACES_KEY = 'orbit_saved_places_v1';
const LS_PACKS_KEY = 'orbit_offline_packs_v1';

const NAV_ITEMS: { id: NavTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'hub', label: 'Services', icon: LayoutGrid },
  { id: 'vault', label: 'Offline Vault', icon: HardDriveDownload },
  { id: 'workflows', label: 'Workflows', icon: Sparkles },
  { id: 'team', label: 'Team Room', icon: Users },
  { id: 'maps', label: 'Maps', icon: MapPin },
];

function safeLoadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `id_${Date.now()}`;
}

function normalizeGroupOrder(order: unknown): ServiceGroupId[] {
  const validIds = SERVICE_GROUPS.map((g) => g.id);
  const incoming = Array.isArray(order)
    ? order.filter((id): id is ServiceGroupId => validIds.includes(id as ServiceGroupId))
    : [];
  return [...incoming, ...validIds.filter((id) => !incoming.includes(id))].slice(0, 8);
}

function normalizeHiddenGroups(hidden: unknown): ServiceGroupId[] {
  const validIds = SERVICE_GROUPS.map((g) => g.id);
  if (!Array.isArray(hidden)) return [];
  return Array.from(
    new Set(hidden.filter((id): id is ServiceGroupId => validIds.includes(id as ServiceGroupId)))
  ).slice(0, 7);
}

function normalizeModeId(mode: unknown): ContextModeId {
  const validModes: ContextModeId[] = ['default', 'work', 'travel', 'creative', 'deep-focus'];
  return validModes.includes(mode as ContextModeId) ? (mode as ContextModeId) : 'default';
}

function normalizeUsageCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([, val]) => typeof val === 'number' && Number.isFinite(val) && val > 0)
    .map(([key, val]) => [key.slice(0, 48), Math.min(9999, Math.floor(val as number))] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 64);
  return Object.fromEntries(entries);
}

function handleFirestoreSafe(error: unknown, operationType: OperationType, path: string | null) {
  if (isFirestoreUnavailableError(error)) {
    // Gracefully stay on local offline cache when the OAuth project does not expose a default Firestore DB
    return;
  }
  handleFirestoreError(error, operationType, path);
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  // Live Google Workspace Feed state (token stays strictly in memory)
  const [workspaceFeed, setWorkspaceFeed] = useState<WorkspaceFeedData | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTabId>('hub');
  const [prevTabIndex, setPrevTabIndex] = useState(0);
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [commandBarOpen, setCommandBarOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const loaded = safeLoadJSON<Partial<UserPreferences>>(LS_PREFS_KEY, DEFAULT_PREFERENCES);
    return {
      ...DEFAULT_PREFERENCES,
      ...loaded,
      activeGroupOrder: normalizeGroupOrder(loaded.activeGroupOrder),
      hiddenGroupIds: normalizeHiddenGroups(loaded.hiddenGroupIds),
      activeModeId: normalizeModeId(loaded.activeModeId),
      serviceUsageCounts: normalizeUsageCounts(loaded.serviceUsageCounts),
    };
  });

  const [documents, setDocuments] = useState<OfflineDocumentItem[]>(() =>
    safeLoadJSON<OfflineDocumentItem[]>(LS_DOCS_KEY, STARTER_OFFLINE_DOCUMENTS)
  );
  const [packs, setPacks] = useState<OfflinePackItem[]>(() =>
    safeLoadJSON<OfflinePackItem[]>(LS_PACKS_KEY, STARTER_OFFLINE_PACKS)
  );
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceBookmark[]>(() =>
    safeLoadJSON<SavedPlaceBookmark[]>(LS_PLACES_KEY, [])
  );
  const [workspaces, setWorkspaces] = useState<TeamWorkspaceItem[]>([]);
  const [activeRoomCode, setActiveRoomCode] = useState<string>('ORBIT-TEAM');
  const [pendingTeamDraft, setPendingTeamDraft] = useState<{
    title: string;
    content: string;
  } | null>(null);

  // ML Workflow Intelligence state
  const [repurposeAlerts, setRepurposeAlerts] = useState<RepurposeAlert[]>([]);
  const [workflowSuggestions, setWorkflowSuggestions] = useState<WorkflowSuggestion[]>([]);
  const [mlLoading, setMlLoading] = useState(false);
  const [mlError, setMlError] = useState<string | null>(null);
  const [mlFocusPrompt, setMlFocusPrompt] = useState('');
  const [lastScannedIso, setLastScannedIso] = useState<string | null>(null);

  // Listen for Google Maps Platform Demo Key quota exceeded events
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Global ⌘K / Ctrl+K Command Bar shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandBarOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Apply personalized dashboard theme to CSS custom properties + Tailwind .dark class
  const activeTheme = useMemo(
    () => THEME_PRESETS.find((t) => t.id === preferences.themeId) ?? THEME_PRESETS[0],
    [preferences.themeId]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', activeTheme.mode === 'dark');
    root.style.setProperty('--orbit-canvas', activeTheme.canvasBg);
    root.style.setProperty('--orbit-surface', activeTheme.surfaceBg);
    root.style.setProperty('--orbit-elevated', activeTheme.surfaceElevated);
    root.style.setProperty('--orbit-border', activeTheme.borderColor);
    root.style.setProperty('--orbit-text', activeTheme.textPrimary);
    root.style.setProperty('--orbit-muted', activeTheme.textSecondary);
    root.style.setProperty('--orbit-accent', activeTheme.accentHex);
    root.style.setProperty('--orbit-accent-text', activeTheme.accentText);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', activeTheme.canvasBg);
    }
  }, [activeTheme]);

  // Persist local offline caches so documents, packs & preferences are instantly available offline
  useEffect(() => {
    try {
      localStorage.setItem(LS_PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota errors
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_DOCS_KEY, JSON.stringify(documents));
    } catch {
      // Ignore storage quota errors
    }
  }, [documents]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PACKS_KEY, JSON.stringify(packs));
    } catch {
      // Ignore storage quota errors
    }
  }, [packs]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PLACES_KEY, JSON.stringify(savedPlaces));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedPlaces]);

  // Firebase + Workspace Auth listener (access token remains strictly in memory)
  useEffect(() => {
    const unsub = subscribeWorkspaceAuth((nextUser, token) => {
      setUser(nextUser);
      setWorkspaceToken(token);
      if (!nextUser) {
        setWorkspaceFeed(null);
        setWorkspaceError(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load Live Google Workspace Feed whenever an in-memory access token is available
  const refreshWorkspaceFeed = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken ?? workspaceToken;
      if (!token) return;
      setWorkspaceLoading(true);
      setWorkspaceError(null);
      try {
        const data = await fetchFullWorkspaceFeed(token);
        setWorkspaceFeed(data);
      } catch (err) {
        if (err instanceof WorkspaceAuthExpiredError) {
          clearWorkspaceAccessToken();
          setWorkspaceToken(null);
          setWorkspaceError('Google Workspace session expired. Sign in again to refresh.');
        } else {
          setWorkspaceError(
            err instanceof Error ? err.message : 'Unable to refresh Workspace feed right now.'
          );
        }
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [workspaceToken]
  );

  useEffect(() => {
    if (workspaceToken && isOnline) {
      void refreshWorkspaceFeed(workspaceToken);
    }
  }, [workspaceToken, isOnline, refreshWorkspaceFeed]);

  // Sync User Profile, Offline Documents, Offline Packs, Saved Places, and Team Workspaces with Firestore when signed in
  useEffect(() => {
    if (!authReady || !user || !db || !hasFirestoreDatabase) return;
    const firestore = db;
    const uid = user.uid;
    const profilePath = `users/${uid}`;
    const profileRef = doc(firestore, 'users', uid);

    // Ensure profile document exists in Firestore
    getDoc(profileRef)
      .then(async (snap) => {
        if (!snap.exists()) {
          const initialPayload = {
            uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'Workspace Member').slice(0, 120),
            themeId: preferences.themeId,
            transitionStyle: preferences.transitionStyle,
            density: preferences.density,
            pinnedServiceIds: preferences.pinnedServiceIds.slice(0, 12),
            customServices: preferences.customServices.slice(0, 10),
            activeGroupOrder: normalizeGroupOrder(preferences.activeGroupOrder),
            hiddenGroupIds: normalizeHiddenGroups(preferences.hiddenGroupIds),
            activeModeId: normalizeModeId(preferences.activeModeId),
            serviceUsageCounts: normalizeUsageCounts(preferences.serviceUsageCounts),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          try {
            await setDoc(profileRef, initialPayload);
          } catch (err) {
            handleFirestoreSafe(err, OperationType.CREATE, profilePath);
          }
        }
      })
      .catch((err) => {
        handleFirestoreSafe(err, OperationType.GET, profilePath);
      });

    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        setPreferences((prev) => ({
          displayName: typeof data.displayName === 'string' ? data.displayName : prev.displayName,
          themeId: data.themeId || prev.themeId,
          transitionStyle: data.transitionStyle || prev.transitionStyle,
          density: data.density || prev.density,
          pinnedServiceIds: Array.isArray(data.pinnedServiceIds) ? data.pinnedServiceIds : prev.pinnedServiceIds,
          customServices: Array.isArray(data.customServices) ? data.customServices : prev.customServices,
          activeGroupOrder: normalizeGroupOrder(
            Array.isArray(data.activeGroupOrder) ? data.activeGroupOrder : prev.activeGroupOrder
          ),
          hiddenGroupIds: normalizeHiddenGroups(
            Array.isArray(data.hiddenGroupIds) ? data.hiddenGroupIds : prev.hiddenGroupIds
          ),
          activeModeId: normalizeModeId(data.activeModeId ?? prev.activeModeId),
          serviceUsageCounts: data.serviceUsageCounts
            ? normalizeUsageCounts(data.serviceUsageCounts)
            : prev.serviceUsageCounts,
        }));
      },
      (error) => {
        handleFirestoreSafe(error, OperationType.GET, profilePath);
      }
    );

    const docsPath = `users/${uid}/documents`;
    const docsQuery = query(collection(firestore, 'users', uid, 'documents'), where('ownerId', '==', uid));
    const unsubDocs = onSnapshot(
      docsQuery,
      (snap) => {
        if (snap.empty) return;
        const synced: OfflineDocumentItem[] = snap.docs.map((d) => {
          const data = d.data();
          const updatedAtIso = data.updatedAt?.toDate
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString();
          return {
            id: d.id,
            ownerId: data.ownerId || uid,
            title: data.title || 'Untitled',
            content: data.content || '',
            serviceType: data.serviceType || 'docs',
            category: data.category || 'General',
            offlinePinned: Boolean(data.offlinePinned),
            updatedAtIso,
            syncState: snap.metadata.hasPendingWrites ? 'pending' : 'synced',
          };
        });
        synced.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
        setDocuments(synced);
      },
      (error) => {
        handleFirestoreSafe(error, OperationType.LIST, docsPath);
      }
    );

    const packsPath = `users/${uid}/packs`;
    const packsQuery = query(collection(firestore, 'users', uid, 'packs'), where('ownerId', '==', uid));
    const unsubPacks = onSnapshot(
      packsQuery,
      (snap) => {
        if (snap.empty) return;
        const syncedPacks: OfflinePackItem[] = snap.docs.map((d) => {
          const data = d.data();
          const updatedAtIso = data.updatedAt?.toDate
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString();
          return {
            id: d.id,
            ownerId: data.ownerId || uid,
            title: data.title || 'Offline Pack',
            packType:
              data.packType === 'meeting' || data.packType === 'project' ? data.packType : 'trip',
            notes: typeof data.notes === 'string' ? data.notes : '',
            docIds: Array.isArray(data.docIds) ? data.docIds : [],
            placeIds: Array.isArray(data.placeIds) ? data.placeIds : [],
            workspaceRoomCode: typeof data.workspaceRoomCode === 'string' ? data.workspaceRoomCode : '',
            checklist: Array.isArray(data.checklist) ? data.checklist : [],
            updatedAtIso,
            syncState: snap.metadata.hasPendingWrites ? 'pending' : 'synced',
          };
        });
        syncedPacks.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
        setPacks(syncedPacks);
      },
      (error) => {
        handleFirestoreSafe(error, OperationType.LIST, packsPath);
      }
    );

    const placesPath = `users/${uid}/places`;
    const placesQuery = query(collection(firestore, 'users', uid, 'places'), where('ownerId', '==', uid));
    const unsubPlaces = onSnapshot(
      placesQuery,
      (snap) => {
        const list: SavedPlaceBookmark[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: data.ownerId || uid,
            placeId: data.placeId || '',
            label: data.label || 'Saved Place',
            createdAtIso: data.createdAt?.toDate
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString(),
          };
        });
        setSavedPlaces(list);
      },
      (error) => {
        handleFirestoreSafe(error, OperationType.LIST, placesPath);
      }
    );

    const wsPath = 'workspaces';
    const wsQuery = query(collection(firestore, 'workspaces'), where('memberIds', 'array-contains', uid));
    const unsubWorkspaces = onSnapshot(
      wsQuery,
      (snap) => {
        const list: TeamWorkspaceItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: data.ownerId,
            ownerName: data.ownerName || 'Owner',
            roomCode: data.roomCode || d.id,
            title: data.title || 'Workspace',
            content: data.content || '',
            linkedServices: Array.isArray(data.linkedServices) ? data.linkedServices : [],
            memberIds: Array.isArray(data.memberIds) ? data.memberIds : [uid],
            status: data.status === 'archived' ? 'archived' : 'active',
            updatedAtIso: data.updatedAt?.toDate
              ? data.updatedAt.toDate().toISOString()
              : new Date().toISOString(),
          };
        });
        setWorkspaces(list);
      },
      (error) => {
        handleFirestoreSafe(error, OperationType.LIST, wsPath);
      }
    );

    return () => {
      unsubProfile();
      unsubDocs();
      unsubPacks();
      unsubPlaces();
      unsubWorkspaces();
    };
  }, [authReady, user]);

  // Preference mutations (local immediately + Firestore sync if signed in)
  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        if (user && db && hasFirestoreDatabase) {
          const profileRef = doc(db, 'users', user.uid);
          const safeUpdate: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          if (patch.displayName !== undefined) safeUpdate.displayName = patch.displayName.slice(0, 120);
          if (patch.themeId !== undefined) safeUpdate.themeId = patch.themeId;
          if (patch.transitionStyle !== undefined) safeUpdate.transitionStyle = patch.transitionStyle;
          if (patch.density !== undefined) safeUpdate.density = patch.density;
          if (patch.pinnedServiceIds !== undefined)
            safeUpdate.pinnedServiceIds = patch.pinnedServiceIds.slice(0, 12);
          if (patch.customServices !== undefined)
            safeUpdate.customServices = patch.customServices.slice(0, 10);
          if (patch.activeGroupOrder !== undefined)
            safeUpdate.activeGroupOrder = normalizeGroupOrder(patch.activeGroupOrder);
          if (patch.hiddenGroupIds !== undefined)
            safeUpdate.hiddenGroupIds = normalizeHiddenGroups(patch.hiddenGroupIds);
          if (patch.activeModeId !== undefined)
            safeUpdate.activeModeId = normalizeModeId(patch.activeModeId);
          if (patch.serviceUsageCounts !== undefined)
            safeUpdate.serviceUsageCounts = normalizeUsageCounts(patch.serviceUsageCounts);

          updateDoc(profileRef, safeUpdate).catch((err) => {
            handleFirestoreSafe(err, OperationType.UPDATE, `users/${user.uid}`);
          });
        }
        return next;
      });
    },
    [user]
  );

  const handleTogglePin = (serviceId: string) => {
    const exists = preferences.pinnedServiceIds.includes(serviceId);
    const next = exists
      ? preferences.pinnedServiceIds.filter((id) => id !== serviceId)
      : [...preferences.pinnedServiceIds, serviceId].slice(0, 12);
    updatePreferences({ pinnedServiceIds: next });
  };

  const handleAddCustomService = (shortcut: CustomServiceShortcut) => {
    const next = [...preferences.customServices, shortcut].slice(0, 10);
    updatePreferences({ customServices: next });
  };

  const handleRemoveCustomService = (id: string) => {
    const nextCustom = preferences.customServices.filter((c) => c.id !== id);
    const nextPinned = preferences.pinnedServiceIds.filter((p) => p !== id);
    updatePreferences({ customServices: nextCustom, pinnedServiceIds: nextPinned });
  };

  // One-Tap Context Mode switch
  const handleSelectContextMode = (modeId: ContextModeId) => {
    const preset = CONTEXT_MODES.find((m) => m.id === modeId) ?? CONTEXT_MODES[0];
    // Unhide the mode's top 3 priority groups so the user sees them immediately
    const topPriority = new Set(preset.priorityGroups.slice(0, 3));
    const nextHidden = (preferences.hiddenGroupIds || []).filter((id) => !topPriority.has(id));
    updatePreferences({
      activeModeId: preset.id,
      themeId: preset.themeId,
      pinnedServiceIds: preset.pinnedServiceIds.slice(0, 12),
      activeGroupOrder: normalizeGroupOrder(preset.priorityGroups),
      hiddenGroupIds: nextHidden,
    });
  };

  // Private service launch habit tracker
  const handleTrackServiceLaunch = useCallback(
    (serviceId: string) => {
      const cleanKey = serviceId.slice(0, 48);
      const nextCounts = normalizeUsageCounts({
        ...(preferences.serviceUsageCounts || {}),
        [cleanKey]: ((preferences.serviceUsageCounts || {})[cleanKey] ?? 0) + 1,
      });
      updatePreferences({ serviceUsageCounts: nextCounts });
    },
    [preferences.serviceUsageCounts, updatePreferences]
  );

  // Offline Vault CRUD
  const handleCreateDoc = async (docInput: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }): Promise<string> => {
    const docId = sanitizeId(`doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    const newItem: OfflineDocumentItem = {
      id: docId,
      ownerId: user?.uid || 'local',
      title: docInput.title.trim().slice(0, 160) || 'Untitled Document',
      content: docInput.content.slice(0, 50000),
      serviceType: docInput.serviceType,
      category: docInput.category.trim().slice(0, 40) || 'General',
      offlinePinned: docInput.offlinePinned,
      updatedAtIso: new Date().toISOString(),
      syncState: user ? 'pending' : 'offline-only',
    };
    setDocuments((prev) => [newItem, ...prev]);

    if (user && db && hasFirestoreDatabase) {
      const path = `users/${user.uid}/documents/${docId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'documents', docId), {
          ownerId: user.uid,
          title: newItem.title,
          content: newItem.content,
          serviceType: newItem.serviceType,
          category: newItem.category,
          offlinePinned: newItem.offlinePinned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreSafe(err, OperationType.CREATE, path);
      }
    }
    return docId;
  };

  const handleUpdateDoc = async (
    id: string,
    patch: Partial<
      Pick<OfflineDocumentItem, 'title' | 'content' | 'serviceType' | 'category' | 'offlinePinned'>
    >
  ) => {
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, ...patch, updatedAtIso: new Date().toISOString() } : d
      )
    );

    if (user && db && hasFirestoreDatabase) {
      const docId = sanitizeId(id);
      const path = `users/${user.uid}/documents/${docId}`;
      const existingDoc = documents.find((d) => d.id === id);
      try {
        const ref = doc(db, 'users', user.uid, 'documents', docId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (patch.title !== undefined) cleanPatch.title = patch.title.slice(0, 160);
          if (patch.content !== undefined) cleanPatch.content = patch.content.slice(0, 50000);
          if (patch.serviceType !== undefined) cleanPatch.serviceType = patch.serviceType;
          if (patch.category !== undefined) cleanPatch.category = patch.category.slice(0, 40);
          if (patch.offlinePinned !== undefined) cleanPatch.offlinePinned = patch.offlinePinned;
          await updateDoc(ref, cleanPatch);
        } else if (existingDoc) {
          await setDoc(ref, {
            ownerId: user.uid,
            title: (patch.title ?? existingDoc.title).slice(0, 160),
            content: (patch.content ?? existingDoc.content).slice(0, 50000),
            serviceType: patch.serviceType ?? existingDoc.serviceType,
            category: (patch.category ?? existingDoc.category).slice(0, 40),
            offlinePinned: patch.offlinePinned ?? existingDoc.offlinePinned,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreSafe(err, OperationType.UPDATE, path);
      }
    }
  };

  const handleDeleteDoc = async (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    if (user && db && hasFirestoreDatabase) {
      const docId = sanitizeId(id);
      const path = `users/${user.uid}/documents/${docId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'documents', docId));
      } catch (err) {
        handleFirestoreSafe(err, OperationType.DELETE, path);
      }
    }
  };

  // Offline Trip & Meeting Packs CRUD
  const handleCreatePack = async (packInput: {
    title: string;
    packType: 'trip' | 'meeting' | 'project';
    notes: string;
    docIds: string[];
    placeIds: string[];
    workspaceRoomCode: string;
    checklist: OfflinePackChecklistItem[];
  }): Promise<string> => {
    const packId = sanitizeId(`pack_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    const newPack: OfflinePackItem = {
      id: packId,
      ownerId: user?.uid || 'local',
      title: packInput.title.trim().slice(0, 120) || 'Offline Pack',
      packType: packInput.packType,
      notes: packInput.notes.slice(0, 10000),
      docIds: packInput.docIds.slice(0, 20),
      placeIds: packInput.placeIds.slice(0, 20),
      workspaceRoomCode: packInput.workspaceRoomCode.slice(0, 24),
      checklist: packInput.checklist.slice(0, 25),
      updatedAtIso: new Date().toISOString(),
      syncState: user ? 'pending' : 'offline-only',
    };
    setPacks((prev) => [newPack, ...prev]);

    if (user && db && hasFirestoreDatabase) {
      const path = `users/${user.uid}/packs/${packId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'packs', packId), {
          ownerId: user.uid,
          title: newPack.title,
          packType: newPack.packType,
          notes: newPack.notes,
          docIds: newPack.docIds,
          placeIds: newPack.placeIds,
          workspaceRoomCode: newPack.workspaceRoomCode,
          checklist: newPack.checklist,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreSafe(err, OperationType.CREATE, path);
      }
    }
    return packId;
  };

  const handleUpdatePack = async (
    id: string,
    patch: Partial<
      Pick<
        OfflinePackItem,
        'title' | 'packType' | 'notes' | 'docIds' | 'placeIds' | 'workspaceRoomCode' | 'checklist'
      >
    >
  ) => {
    setPacks((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAtIso: new Date().toISOString() } : p
      )
    );

    if (user && db && hasFirestoreDatabase) {
      const packId = sanitizeId(id);
      const path = `users/${user.uid}/packs/${packId}`;
      const existingPack = packs.find((p) => p.id === id);
      try {
        const ref = doc(db, 'users', user.uid, 'packs', packId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (patch.title !== undefined) cleanPatch.title = patch.title.slice(0, 120);
          if (patch.packType !== undefined) cleanPatch.packType = patch.packType;
          if (patch.notes !== undefined) cleanPatch.notes = patch.notes.slice(0, 10000);
          if (patch.docIds !== undefined) cleanPatch.docIds = patch.docIds.slice(0, 20);
          if (patch.placeIds !== undefined) cleanPatch.placeIds = patch.placeIds.slice(0, 20);
          if (patch.workspaceRoomCode !== undefined)
            cleanPatch.workspaceRoomCode = patch.workspaceRoomCode.slice(0, 24);
          if (patch.checklist !== undefined) cleanPatch.checklist = patch.checklist.slice(0, 25);
          await updateDoc(ref, cleanPatch);
        } else if (existingPack) {
          await setDoc(ref, {
            ownerId: user.uid,
            title: (patch.title ?? existingPack.title).slice(0, 120),
            packType: patch.packType ?? existingPack.packType,
            notes: (patch.notes ?? existingPack.notes).slice(0, 10000),
            docIds: (patch.docIds ?? existingPack.docIds).slice(0, 20),
            placeIds: (patch.placeIds ?? existingPack.placeIds).slice(0, 20),
            workspaceRoomCode: (patch.workspaceRoomCode ?? existingPack.workspaceRoomCode).slice(0, 24),
            checklist: (patch.checklist ?? existingPack.checklist).slice(0, 25),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreSafe(err, OperationType.UPDATE, path);
      }
    }
  };

  const handleDeletePack = async (id: string) => {
    setPacks((prev) => prev.filter((p) => p.id !== id));
    if (user && db && hasFirestoreDatabase) {
      const packId = sanitizeId(id);
      const path = `users/${user.uid}/packs/${packId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'packs', packId));
      } catch (err) {
        handleFirestoreSafe(err, OperationType.DELETE, path);
      }
    }
  };

  // Saved Places CRUD (ToS compliant: stores Place ID + label only)
  const handleSavePlaceBookmark = async (placeId: string, label: string) => {
    const bookmarkId = sanitizeId(`plc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
    const nextItem: SavedPlaceBookmark = {
      id: bookmarkId,
      ownerId: user?.uid || 'local',
      placeId: placeId.slice(0, 256),
      label: label.slice(0, 120),
      createdAtIso: new Date().toISOString(),
    };
    setSavedPlaces((prev) => [nextItem, ...prev]);

    if (user && db && hasFirestoreDatabase) {
      const path = `users/${user.uid}/places/${bookmarkId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'places', bookmarkId), {
          ownerId: user.uid,
          placeId: nextItem.placeId,
          label: nextItem.label,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreSafe(err, OperationType.CREATE, path);
      }
    }
  };

  const handleDeletePlaceBookmark = async (bookmarkId: string) => {
    setSavedPlaces((prev) => prev.filter((p) => p.id !== bookmarkId));
    if (user && db && hasFirestoreDatabase) {
      const safeId = sanitizeId(bookmarkId);
      const path = `users/${user.uid}/places/${safeId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'places', safeId));
      } catch (err) {
        handleFirestoreSafe(err, OperationType.DELETE, path);
      }
    }
  };

  // Team Workspace Firestore persistence
  const handleCreateWorkspace = async (roomCode: string, title: string, content: string) => {
    const cleanCode = roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (!user || !db || !hasFirestoreDatabase) return;
    const path = `workspaces/${cleanCode}`;
    try {
      await setDoc(doc(db, 'workspaces', cleanCode), {
        ownerId: user.uid,
        ownerName: (user.displayName || user.email?.split('@')[0] || 'Team Lead').slice(0, 120),
        roomCode: cleanCode,
        title: title.slice(0, 160),
        content: content.slice(0, 80000),
        linkedServices: ['docs', 'meet', 'drive', 'maps'],
        memberIds: [user.uid],
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreSafe(err, OperationType.CREATE, path);
    }
  };

  const handleJoinWorkspaceByCode = async (roomCode: string) => {
    const cleanCode = roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (!user || !db || !hasFirestoreDatabase) return;
    try {
      await updateDoc(doc(db, 'workspaces', cleanCode), {
        memberIds: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Room may be WebSocket-only or user already member; WebSocket join still succeeds seamlessly
    }
  };

  const handlePersistWorkspaceUpdate = async (
    roomCode: string,
    title: string,
    content: string,
    linkedServices: string[]
  ) => {
    if (!user || !db || !hasFirestoreDatabase) return;
    const cleanCode = roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    const existsInState = workspaces.some((w) => w.roomCode === cleanCode);
    if (!existsInState) return;
    const path = `workspaces/${cleanCode}`;
    try {
      await updateDoc(doc(db, 'workspaces', cleanCode), {
        title: title.slice(0, 160),
        content: content.slice(0, 80000),
        linkedServices: linkedServices.slice(0, 8),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreSafe(err, OperationType.UPDATE, path);
    }
  };

  const handleArchiveWorkspace = async (roomCode: string) => {
    if (!user || !db || !hasFirestoreDatabase) return;
    const cleanCode = roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    const path = `workspaces/${cleanCode}`;
    try {
      await updateDoc(doc(db, 'workspaces', cleanCode), {
        status: 'archived',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreSafe(err, OperationType.UPDATE, path);
    }
  };

  // ML Workflow Intelligence API call (server-side Gemini 4 Hydrogen)
  const runWorkflowScan = useCallback(
    async (overridePrompt?: string) => {
      setMlLoading(true);
      setMlError(null);
      try {
        const response = await fetch('/api/ai/workflow-insights', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            focusQuery: overridePrompt ?? mlFocusPrompt,
            documents: documents.slice(0, 8),
            pinnedServices: preferences.pinnedServiceIds,
            workspaces: workspaces.slice(0, 4),
            savedPlaces: savedPlaces.slice(0, 6),
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Workflow analysis failed.');
        }
        setRepurposeAlerts(Array.isArray(data.repurposeAlerts) ? data.repurposeAlerts : []);
        setWorkflowSuggestions(
          Array.isArray(data.workflowSuggestions) ? data.workflowSuggestions : []
        );
        setLastScannedIso(data.generatedAt || new Date().toISOString());
      } catch (err) {
        setMlError(
          err instanceof Error
            ? err.message
            : 'Unable to reach workflow intelligence service. Please try again.'
        );
      } finally {
        setMlLoading(false);
      }
    },
    [mlFocusPrompt, documents, preferences.pinnedServiceIds, workspaces, savedPlaces]
  );

  // Navigation with directional fluid transitions
  const navigateTo = (nextTab: NavTabId) => {
    const currentIdx = NAV_ITEMS.findIndex((i) => i.id === activeTab);
    setPrevTabIndex(currentIdx);
    setActiveTab(nextTab);
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setWorkspaceError(null);
    try {
      const { user: signedInUser, accessToken } = await signInWithGoogle();
      setUser(signedInUser);
      setWorkspaceToken(accessToken);
      if (accessToken) {
        void refreshWorkspaceFeed(accessToken);
      }
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      setWorkspaceError('Sign-in popup was cancelled or blocked. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setWorkspaceToken(null);
    setWorkspaceFeed(null);
    setWorkspaceError(null);
    await signOutUser();
  };

  const handleSendToTeam = (title: string, content: string) => {
    setPendingTeamDraft({ title, content });
    navigateTo('team');
  };

  const handleOpenTeamRoom = (roomCode: string) => {
    setPendingTeamDraft(null);
    setActiveRoomCode(roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'ORBIT-TEAM');
    navigateTo('team');
  };

  const handleScanSpecificDoc = (docItem: OfflineDocumentItem) => {
    const prompt = `Focus on repurposing "${docItem.title}" (${docItem.serviceType}): ${docItem.content.slice(0, 320)}`;
    setMlFocusPrompt(prompt);
    navigateTo('workflows');
    void runWorkflowScan(prompt);
  };

  const currentTabIndex = NAV_ITEMS.findIndex((i) => i.id === activeTab);
  const direction = currentTabIndex >= prevTabIndex ? 1 : -1;

  const transitionVariants = useMemo(() => {
    if (preferences.transitionStyle === 'focus-scale') {
      return {
        initial: { opacity: 0, scale: 0.98 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.98 },
      };
    }
    if (preferences.transitionStyle === 'crisp-fade') {
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      };
    }
    // fluid-slide
    return {
      initial: { opacity: 0, x: direction * 20 },
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: direction * -20 },
    };
  }, [preferences.transitionStyle, direction]);

  const currentUserId = user?.uid || 'guest_local';
  const currentUserName =
    user?.displayName || user?.email?.split('@')[0] || preferences.displayName || 'Guest';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Required Google Maps Platform Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Clean 3-Zone Top Bar Contract */}
      <header
        className="sticky top-0 z-30 h-14 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--orbit-surface) 88%, transparent)',
          borderColor: 'var(--orbit-border)',
        }}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element brand wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('hub')}
            className="font-display text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0"
          >
            Orbit
          </button>

          {/* Zone 2: 5 concise single-line desktop nav links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'orbit-accent-text font-semibold' : 'orbit-muted hover:opacity-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="orbit-desktop-nav-underline"
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute left-0 right-0 -bottom-[17px] h-0.5 rounded-full"
                      style={{ backgroundColor: 'var(--orbit-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 flex items-center gap-2 whitespace-nowrap shrink-0"
                title={`Signed in as ${user.email || currentUserName}`}
              >
                <span className="max-w-[110px] truncate">{currentUserName}</span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleSignIn()}
                className="min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold orbit-accent-bg hover:opacity-90 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {signingIn ? 'Signing in...' : 'Sign in to Sync'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={transitionVariants.initial}
            animate={transitionVariants.animate}
            exit={transitionVariants.exit}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'hub' && (
              <ServiceHubView
                preferences={preferences}
                offlineDocCount={documents.filter((d) => d.offlinePinned).length}
                activeAlerts={repurposeAlerts}
                workspaceConnected={Boolean(workspaceToken)}
                workspaceSigningIn={signingIn}
                workspaceLoading={workspaceLoading}
                workspaceFeed={workspaceFeed}
                workspaceError={workspaceError}
                onConnectWorkspace={() => void handleSignIn()}
                onRefreshWorkspace={() => void refreshWorkspaceFeed()}
                onPinWorkspaceToVault={handleCreateDoc}
                onTogglePin={handleTogglePin}
                onAddCustomService={handleAddCustomService}
                onRemoveCustomService={handleRemoveCustomService}
                onSelectContextMode={handleSelectContextMode}
                onTrackServiceLaunch={handleTrackServiceLaunch}
                onNavigateTab={navigateTo}
                onOpenThemeDrawer={() => setThemeDrawerOpen(true)}
                onOpenCommandBar={() => setCommandBarOpen(true)}
                onRunQuickScan={() => {
                  navigateTo('workflows');
                  void runWorkflowScan();
                }}
              />
            )}

            {activeTab === 'vault' && (
              <OfflineVaultView
                documents={documents}
                packs={packs}
                savedPlaces={savedPlaces}
                workspaces={workspaces}
                isOnline={isOnline}
                isSignedIn={Boolean(user)}
                onCreateDoc={handleCreateDoc}
                onUpdateDoc={handleUpdateDoc}
                onDeleteDoc={handleDeleteDoc}
                onCreatePack={handleCreatePack}
                onUpdatePack={handleUpdatePack}
                onDeletePack={handleDeletePack}
                onScanDocForAlerts={handleScanSpecificDoc}
                onPromoteToWorkspace={(docItem) =>
                  handleSendToTeam(docItem.title, docItem.content)
                }
                onOpenTeamRoom={handleOpenTeamRoom}
              />
            )}

            {activeTab === 'workflows' && (
              <WorkflowMLView
                alerts={repurposeAlerts}
                workflows={workflowSuggestions}
                isLoading={mlLoading}
                error={mlError}
                lastScannedIso={lastScannedIso}
                focusPrompt={mlFocusPrompt}
                onChangeFocusPrompt={setMlFocusPrompt}
                onRunScan={(custom) => void runWorkflowScan(custom)}
                onSaveTemplateToVault={handleCreateDoc}
                onSendTemplateToTeam={handleSendToTeam}
              />
            )}

            {activeTab === 'team' && (
              <TeamWorkspaceView
                currentUserId={currentUserId}
                currentUserName={currentUserName}
                isSignedIn={Boolean(user)}
                workspaces={workspaces}
                activeRoomCode={activeRoomCode}
                initialDraft={pendingTeamDraft}
                onSelectRoom={(code) => {
                  setPendingTeamDraft(null);
                  setActiveRoomCode(code);
                }}
                onCreateWorkspace={handleCreateWorkspace}
                onJoinWorkspaceByCode={handleJoinWorkspaceByCode}
                onPersistWorkspaceUpdate={handlePersistWorkspaceUpdate}
                onArchiveWorkspace={handleArchiveWorkspace}
                onSaveOfflineCopy={handleCreateDoc}
                onScanWorkspaceForAlerts={(t, c) => {
                  const p = `Analyze team workspace "${t}" for cross-service reuse: ${c.slice(0, 320)}`;
                  setMlFocusPrompt(p);
                  navigateTo('workflows');
                  void runWorkflowScan(p);
                }}
              />
            )}

            {activeTab === 'maps' && (
              <MapsHubView
                savedPlaces={savedPlaces}
                onSavePlaceBookmark={handleSavePlaceBookmark}
                onDeletePlaceBookmark={handleDeletePlaceBookmark}
                onSaveRouteToVault={handleCreateDoc}
                onSharePlaceToWorkspace={handleSendToTeam}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Quiet Footer with Real User Actions */}
        <footer
          className="mt-14 pt-6 border-t flex flex-wrap items-center justify-between gap-4 text-xs orbit-muted"
          style={{ borderColor: 'var(--orbit-border)' }}
        >
          <div>
            Orbit Hub · {activeTheme.name} ·{' '}
            {workspaceToken
              ? 'Google Workspace connected'
              : user
              ? 'Signed in'
              : 'Offline-ready local mode'}
          </div>
          <div className="flex items-center gap-3">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setCommandBarOpen(true)}
              className="hover:underline font-medium"
            >
              Quick .new (⌘K)
            </button>
            <button
              type="button"
              onClick={() => setThemeDrawerOpen(true)}
              className="hover:underline font-medium"
            >
              Theme & Motion
            </button>
          </div>
        </footer>
      </main>

      {/* Mobile & Desktop Floating Instant .new / Quick Capture Action Button */}
      <button
        type="button"
        onClick={() => setCommandBarOpen(true)}
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 w-13 h-13 rounded-2xl orbit-accent-bg shadow-lg hover:opacity-95 active:scale-95 transition-transform flex items-center justify-center"
        aria-label="Open Instant .new Actions and Quick Capture"
        title="Instant .new & Command Bar (⌘K)"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Mobile-First Thumb-Zone Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md pb-safe"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--orbit-surface) 92%, transparent)',
          borderColor: 'var(--orbit-border)',
        }}
      >
        <div className="grid grid-cols-5 items-center h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'orbit-accent-text font-semibold' : 'orbit-muted'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] tracking-tight whitespace-nowrap">
                  {item.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Non-Intrusive Offline Connectivity Indicator */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <CloudOff className="w-4 h-4 shrink-0" />
          Offline Mode — Cached documents remain available.
        </div>
      )}

      {/* Instant .new & Command Bar Modal */}
      <CommandBarModal
        open={commandBarOpen}
        onClose={() => setCommandBarOpen(false)}
        customServices={preferences.customServices}
        onNavigateTab={navigateTo}
        onTrackServiceLaunch={handleTrackServiceLaunch}
        onQuickSaveOfflineNote={handleCreateDoc}
      />

      {/* Personalized Theme & Motion Drawer */}
      <ThemeDrawer
        open={themeDrawerOpen}
        onClose={() => setThemeDrawerOpen(false)}
        preferences={preferences}
        isSignedIn={Boolean(user)}
        onUpdatePreferences={updatePreferences}
      />
    </div>
  );
}
