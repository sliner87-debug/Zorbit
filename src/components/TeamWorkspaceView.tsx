import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  HardDriveDownload,
  LogIn,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GOOGLE_SERVICES } from '../data/services';
import {
  CollaboratorPresence,
  OfflineDocServiceType,
  TeamWorkspaceItem,
  WorkspaceCommentItem,
} from '../types';

interface TeamWorkspaceViewProps {
  currentUserId: string;
  currentUserName: string;
  isSignedIn: boolean;
  workspaces: TeamWorkspaceItem[];
  activeRoomCode: string;
  initialDraft?: { title: string; content: string } | null;
  onSelectRoom: (roomCode: string) => void;
  onCreateWorkspace: (roomCode: string, title: string, content: string) => Promise<void>;
  onJoinWorkspaceByCode: (roomCode: string) => Promise<void>;
  onPersistWorkspaceUpdate: (roomCode: string, title: string, content: string, linkedServices: string[]) => Promise<void>;
  onArchiveWorkspace: (roomCode: string) => Promise<void>;
  onSaveOfflineCopy: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
  onScanWorkspaceForAlerts: (title: string, content: string) => void;
}

export const TeamWorkspaceView: React.FC<TeamWorkspaceViewProps> = ({
  currentUserId,
  currentUserName,
  isSignedIn,
  workspaces,
  activeRoomCode,
  initialDraft,
  onSelectRoom,
  onCreateWorkspace,
  onJoinWorkspaceByCode,
  onPersistWorkspaceUpdate,
  onArchiveWorkspace,
  onSaveOfflineCopy,
  onScanWorkspaceForAlerts,
}) => {
  const [wsConnected, setWsConnected] = useState(false);
  const [participants, setParticipants] = useState<CollaboratorPresence[]>([]);
  const [title, setTitle] = useState(initialDraft?.title || `Team Room ${activeRoomCode}`);
  const [content, setContent] = useState(
    initialDraft?.content ||
      `# Project Plan (${activeRoomCode})\n\n## Shared Deliverables\n- Review offline vault docs\n- Sync milestones to Google Calendar\n- Share route details from Google Maps\n`
  );
  const [linkedServices, setLinkedServices] = useState<string[]>(['docs', 'meet', 'drive', 'maps']);
  const [comments, setComments] = useState<WorkspaceCommentItem[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [lastEditor, setLastEditor] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [pinnedCopy, setPinnedCopy] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const isRemoteUpdateRef = useRef(false);
  const persistTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const activeWorkspaceMeta = workspaces.find((w) => w.roomCode === activeRoomCode);
  const isArchived = activeWorkspaceMeta?.status === 'archived';
  const isOwner = activeWorkspaceMeta?.ownerId === currentUserId;

  // Apply external draft injection (e.g. from Maps, Vault, or ML Workflows)
  useEffect(() => {
    if (!initialDraft) return;
    setTitle(initialDraft.title);
    setContent(initialDraft.content);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'doc:update',
          title: initialDraft.title,
          content: initialDraft.content,
          linkedServices,
          section: 'Imported block',
        })
      );
    }
  }, [initialDraft]);

  // Connect to real WebSocket server for live multi-user room sync
  useEffect(() => {
    let closedByEffect = false;

    const connect = () => {
      let ws: WebSocket;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        ws = new WebSocket(wsUrl);
      } catch {
        setWsConnected(false);
        if (!closedByEffect) {
          reconnectTimerRef.current = window.setTimeout(connect, 3000);
        }
        return;
      }
      wsRef.current = ws;

      ws.onerror = () => {
        // Reconnection is handled cleanly by onclose
      };

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: activeRoomCode,
            userId: currentUserId,
            userName: currentUserName,
            initialTitle: activeWorkspaceMeta?.title || initialDraft?.title,
            initialContent: activeWorkspaceMeta?.content || initialDraft?.content,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'room:init') {
            isRemoteUpdateRef.current = true;
            setTitle(msg.title);
            setContent(msg.content);
            setLinkedServices(Array.isArray(msg.linkedServices) ? msg.linkedServices : ['docs', 'meet']);
            setParticipants(Array.isArray(msg.participants) ? msg.participants : []);
            setComments(
              Array.isArray(msg.comments)
                ? msg.comments.map((c: any) => ({
                    id: c.id,
                    workspaceId: activeRoomCode,
                    authorId: c.authorId,
                    authorName: c.authorName,
                    body: c.body,
                    createdAtIso: c.createdAt,
                  }))
                : []
            );
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 0);
          } else if (msg.type === 'presence:update') {
            setParticipants(Array.isArray(msg.participants) ? msg.participants : []);
          } else if (msg.type === 'doc:update') {
            isRemoteUpdateRef.current = true;
            setTitle(msg.title);
            setContent(msg.content);
            if (Array.isArray(msg.linkedServices)) {
              setLinkedServices(msg.linkedServices);
            }
            setLastEditor(msg.editorName || 'Collaborator');
            setTimeout(() => {
              isRemoteUpdateRef.current = false;
            }, 0);
          } else if (msg.type === 'comment:created' && msg.comment) {
            const incomingComment: WorkspaceCommentItem = {
              id: msg.comment.id,
              workspaceId: activeRoomCode,
              authorId: msg.comment.authorId,
              authorName: msg.comment.authorName,
              body: msg.comment.body,
              createdAtIso: msg.comment.createdAt,
            };
            // Idempotent append guard
            setComments((prev) =>
              prev.some((c) => c.id === incomingComment.id) ? prev : [...prev, incomingComment]
            );
          }
        } catch (err) {
          console.error('Failed to parse WebSocket update:', err);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByEffect) {
          reconnectTimerRef.current = window.setTimeout(connect, 2200);
        }
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      wsRef.current?.close();
    };
  }, [activeRoomCode, currentUserId, currentUserName]);

  const emitDocChange = (nextTitle: string, nextContent: string, nextServices: string[], section: string) => {
    if (isRemoteUpdateRef.current || isArchived) return;

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'doc:update',
          title: nextTitle,
          content: nextContent,
          linkedServices: nextServices,
          section,
        })
      );
    }

    if (isSignedIn) {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = window.setTimeout(() => {
        void onPersistWorkspaceUpdate(activeRoomCode, nextTitle, nextContent, nextServices);
      }, 900);
    }
  };

  const handleTitleChange = (val: string) => {
    const clamped = val.slice(0, 160);
    setTitle(clamped);
    emitDocChange(clamped, content, linkedServices, 'Title');
  };

  const handleContentChange = (val: string) => {
    const clamped = val.slice(0, 80000);
    setContent(clamped);
    emitDocChange(title, clamped, linkedServices, 'Editor');
  };

  const handleToggleLinkedService = (serviceId: string) => {
    const next = linkedServices.includes(serviceId)
      ? linkedServices.filter((s) => s !== serviceId)
      : [...linkedServices, serviceId].slice(0, 8);
    setLinkedServices(next);
    emitDocChange(title, content, next, 'Linked Apps');
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentInput.trim().slice(0, 2000);
    if (!trimmed) return;
    const id = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'comment:add',
          id,
          authorName: currentUserName,
          body: trimmed,
        })
      );
    }
    setCommentInput('');
  };

  const handleCreateRoom = async () => {
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const code = `ORBIT-${randomNum}`;
    const roomTitle = `Team Sprint ${randomNum}`;
    const roomBody = `# ${roomTitle}\n\n## Live Agenda\n- Shared Google Docs & Sheets references\n- Live action items\n`;
    await onCreateWorkspace(code, roomTitle, roomBody);
    onSelectRoom(code);
  };

  const handleJoinRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (cleaned.length < 4) return;
    await onJoinWorkspaceByCode(cleaned);
    onSelectRoom(cleaned);
    setJoinCodeInput('');
  };

  const copyRoomCode = () => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(activeRoomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handlePinOfflineCopy = async () => {
    await onSaveOfflineCopy({
      title: `${title} (Offline Snapshot)`.slice(0, 160),
      content,
      serviceType: 'docs',
      category: 'Team',
      offlinePinned: true,
    });
    setPinnedCopy(true);
    setTimeout(() => setPinnedCopy(false), 1800);
  };

  const quickLinkable = GOOGLE_SERVICES.filter((s) =>
    ['docs', 'sheets', 'slides', 'meet', 'drive', 'calendar', 'maps', 'notebooklm'].includes(s.id)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Collaborative Team Workspace
          </h1>
          <div className="text-xs sm:text-sm orbit-muted flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              {wsConnected ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-500" />
              )}
              {wsConnected ? 'Live sync connected' : 'Reconnecting...'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Room {activeRoomCode}</span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-mono-tabular">{participants.length || 1}</span> active now
            </span>
            {lastEditor && (
              <>
                <span aria-hidden="true">·</span>
                <span>Updated by {lastEditor}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyRoomCode}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-surface flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Copied Code' : `Copy ${activeRoomCode}`}
          </button>

          <button
            type="button"
            onClick={() => void handleCreateRoom()}
            className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold orbit-accent-bg hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Room
          </button>
        </div>
      </div>

      {/* Room Switcher + Join by Code + Active Collaborators */}
      <div className="rounded-2xl border p-4 orbit-surface flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 mr-2">
            <Users className="w-4 h-4 orbit-muted" />
            <span className="text-xs font-semibold">Live Presence:</span>
          </div>
          {participants.length > 0 ? (
            participants.map((p) => (
              <div
                key={p.clientId}
                className="flex items-center gap-2 pr-3 pl-1.5 py-1 rounded-xl border orbit-elevated text-xs"
              >
                <span
                  className="w-6 h-6 rounded-lg text-[11px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: p.color }}
                >
                  {p.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="font-medium truncate max-w-[110px]">{p.name}</span>
                <span className="orbit-muted text-[11px]">{p.activeSection}</span>
              </div>
            ))
          ) : (
            <span className="text-xs orbit-muted">
              Open a second browser window with room code <strong className="font-mono">{activeRoomCode}</strong> to edit together live.
            </span>
          )}
        </div>

        <form onSubmit={handleJoinRoomSubmit} className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value)}
            placeholder="Join code (e.g. ORBIT-2040)"
            maxLength={24}
            className="min-h-[40px] w-44 px-3 rounded-xl border text-xs font-mono uppercase orbit-surface"
            style={{ borderColor: 'var(--orbit-border)' }}
          />
          <button
            type="submit"
            className="min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold orbit-elevated flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            Join
          </button>
        </form>
      </div>

      {/* Saved Rooms Bar */}
      {workspaces.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {workspaces.map((ws) => (
            <button
              key={ws.roomCode}
              type="button"
              onClick={() => onSelectRoom(ws.roomCode)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 ${
                ws.roomCode === activeRoomCode ? 'orbit-accent-bg border-transparent' : 'orbit-surface'
              }`}
            >
              {ws.title} ({ws.roomCode})
            </button>
          ))}
        </div>
      )}

      {/* Main Collaborative Editor + Comments Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Editor */}
        <div className="lg:col-span-8 rounded-2xl border orbit-surface p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--orbit-border)' }}>
            <input
              type="text"
              value={title}
              disabled={isArchived}
              onChange={(e) => handleTitleChange(e.target.value)}
              onFocus={() =>
                wsRef.current?.readyState === WebSocket.OPEN &&
                wsRef.current.send(JSON.stringify({ type: 'cursor:update', section: 'Title' }))
              }
              maxLength={160}
              aria-label="Workspace title"
              className="font-display text-lg font-bold bg-transparent focus:outline-none flex-1 min-w-0 disabled:opacity-60"
            />
            {isArchived && (
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Archived (Read-Only)
              </span>
            )}
          </div>

          <textarea
            value={content}
            disabled={isArchived}
            onChange={(e) => handleContentChange(e.target.value)}
            onFocus={() =>
              wsRef.current?.readyState === WebSocket.OPEN &&
              wsRef.current.send(JSON.stringify({ type: 'cursor:update', section: 'Body' }))
            }
            rows={13}
            maxLength={80000}
            className="w-full p-4 rounded-xl border text-sm leading-relaxed orbit-surface focus:outline-none focus:ring-2 font-mono disabled:opacity-60"
            style={{ borderColor: 'var(--orbit-border)' }}
          />

          {/* Linked Google Services */}
          <div className="space-y-2">
            <div className="text-xs font-medium orbit-muted">Linked Google Services for this Project</div>
            <div className="flex flex-wrap gap-1.5">
              {quickLinkable.map((svc) => {
                const active = linkedServices.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    disabled={isArchived}
                    onClick={() => handleToggleLinkedService(svc.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'orbit-accent-bg border-transparent' : 'orbit-elevated'
                    }`}
                  >
                    {svc.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--orbit-border)' }}>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePinOfflineCopy()}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {pinnedCopy ? <Check className="w-3.5 h-3.5" /> : <HardDriveDownload className="w-3.5 h-3.5" />}
                {pinnedCopy ? 'Pinned Offline' : 'Pin Offline Copy'}
              </button>

              <button
                type="button"
                onClick={() => onScanWorkspaceForAlerts(title, content)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 orbit-accent-text" />
                Scan for Cross-Uses
              </button>
            </div>

            {isSignedIn && isOwner && !isArchived && (
              <button
                type="button"
                onClick={() => void onArchiveWorkspace(activeRoomCode)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-medium orbit-muted hover:text-amber-600 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Archive className="w-3.5 h-3.5" />
                Archive Room
              </button>
            )}
          </div>
        </div>

        {/* Real-Time Team Comments */}
        <div className="lg:col-span-4 rounded-2xl border orbit-surface p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 orbit-accent-text" />
              Team Thread
            </h2>
            <span className="text-xs orbit-muted font-mono-tabular">{comments.length}</span>
          </div>

          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
            {comments.map((c) => (
              <div key={c.id} className="p-3 rounded-xl border orbit-elevated space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold truncate">{c.authorName}</span>
                  <span className="orbit-muted font-mono-tabular shrink-0">
                    {new Date(c.createdAtIso).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-xs leading-relaxed break-words">{c.body}</p>
              </div>
            ))}

            {comments.length === 0 && (
              <p className="text-xs orbit-muted py-6 text-center">
                No comments yet. Post a live note or review question for teammates in this room.
              </p>
            )}
          </div>

          <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--orbit-border)' }}>
            <input
              type="text"
              value={commentInput}
              disabled={isArchived}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Write a comment..."
              maxLength={2000}
              className="flex-1 min-h-[42px] px-3 rounded-xl border text-xs orbit-surface"
              style={{ borderColor: 'var(--orbit-border)' }}
            />
            <button
              type="submit"
              disabled={isArchived || !commentInput.trim()}
              className="min-w-[42px] min-h-[42px] rounded-xl orbit-accent-bg flex items-center justify-center disabled:opacity-50"
              aria-label="Send comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
