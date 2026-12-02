export type ServiceGroupId =
  | 'ai'
  | 'communication'
  | 'productivity'
  | 'creative'
  | 'media'
  | 'labs'
  | 'cloud-dev'
  | 'everyday';

export type ContextModeId = 'default' | 'work' | 'travel' | 'creative' | 'deep-focus';

export type NavTabId = 'hub' | 'vault' | 'workflows' | 'team' | 'maps';

export type ThemeId =
  | 'studio-paper'
  | 'obsidian-slate'
  | 'nordic-sage'
  | 'midnight-ink'
  | 'swiss-graphite'
  | 'cobalt-dusk';

export type TransitionStyle = 'fluid-slide' | 'focus-scale' | 'crisp-fade';

export type LayoutDensity = 'comfort' | 'compact';

export interface GoogleServiceItem {
  id: string;
  name: string;
  shortDesc: string;
  group: ServiceGroupId;
  subsection?: 'labs' | 'hidden-gems';
  url: string;
  accentHex: string;
  iconKey: string;
  inAppTab?: NavTabId;
  offlineCapable?: boolean;
  repurposeHint: string;
}

export interface ContextModePreset {
  id: ContextModeId;
  label: string;
  tagline: string;
  themeId: ThemeId;
  pinnedServiceIds: string[];
  priorityGroups: ServiceGroupId[];
}

export interface InstantNewAction {
  id: string;
  label: string;
  shortDesc: string;
  url: string;
  accentHex: string;
  iconKey: string;
  serviceId: string;
}

export interface HabitDiscoveryRule {
  id: string;
  triggerServiceIds: string[];
  recommendedServiceId: string;
  headline: string;
  rationale: string;
}

export interface CustomServiceShortcut {
  id: string;
  name: string;
  url: string;
  group: ServiceGroupId;
}

export interface ThemePreset {
  id: ThemeId;
  name: string;
  mode: 'light' | 'dark';
  canvasBg: string;
  surfaceBg: string;
  surfaceElevated: string;
  borderColor: string;
  textPrimary: string;
  textSecondary: string;
  accentHex: string;
  accentText: string;
}

export interface UserPreferences {
  displayName: string;
  themeId: ThemeId;
  transitionStyle: TransitionStyle;
  density: LayoutDensity;
  pinnedServiceIds: string[];
  customServices: CustomServiceShortcut[];
  activeGroupOrder: ServiceGroupId[];
  hiddenGroupIds: ServiceGroupId[];
  activeModeId: ContextModeId;
  serviceUsageCounts: Record<string, number>;
}

export type OfflineDocServiceType =
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'keep'
  | 'notebooklm'
  | 'maps-itinerary';

export interface OfflineDocumentItem {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  serviceType: OfflineDocServiceType;
  category: string;
  offlinePinned: boolean;
  updatedAtIso: string;
  syncState: 'synced' | 'offline-only' | 'pending';
}

export interface OfflinePackChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface OfflinePackItem {
  id: string;
  ownerId: string;
  title: string;
  packType: 'trip' | 'meeting' | 'project';
  notes: string;
  docIds: string[];
  placeIds: string[];
  workspaceRoomCode: string;
  checklist: OfflinePackChecklistItem[];
  updatedAtIso: string;
  syncState: 'synced' | 'offline-only' | 'pending';
}

export interface RepurposeAlert {
  id: string;
  headline: string;
  sourceAsset: string;
  sourceService: string;
  targetServiceId: string;
  targetServiceName: string;
  reason: string;
  impactSummary: string;
  actionLabel: string;
  templateTitle: string;
  templateBody: string;
}

export interface WorkflowStep {
  serviceId: string;
  serviceName: string;
  instruction: string;
}

export interface WorkflowSuggestion {
  id: string;
  title: string;
  summary: string;
  estimatedTimeSaved: string;
  steps: WorkflowStep[];
}

export interface CollaboratorPresence {
  clientId: string;
  userId: string;
  name: string;
  color: string;
  activeSection: string;
  lastActiveAt: number;
}

export interface WorkspaceCommentItem {
  id: string;
  workspaceId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAtIso: string;
}

export interface TeamWorkspaceItem {
  id: string;
  ownerId: string;
  ownerName: string;
  roomCode: string;
  title: string;
  content: string;
  linkedServices: string[];
  memberIds: string[];
  status: 'active' | 'archived';
  updatedAtIso: string;
}

export interface SavedPlaceBookmark {
  id: string;
  ownerId: string;
  placeId: string;
  label: string;
  createdAtIso: string;
}

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  startIso: string;
  endIso?: string;
  location?: string;
  hangoutLink?: string;
  htmlLink?: string;
  isAllDay: boolean;
}

export interface WorkspaceGmailThread {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread: boolean;
  url: string;
}

export interface WorkspaceDriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink: string;
}

export interface WorkspaceTaskItem {
  id: string;
  listTitle: string;
  title: string;
  notes?: string;
  due?: string;
}

export interface WorkspaceFeedData {
  events: WorkspaceCalendarEvent[];
  emails: WorkspaceGmailThread[];
  files: WorkspaceDriveFile[];
  tasks: WorkspaceTaskItem[];
  fetchedAtIso: string;
  errors: Partial<Record<'calendar' | 'gmail' | 'drive' | 'tasks', string>>;
}
