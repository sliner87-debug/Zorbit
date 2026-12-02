import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

// Server-side Gemini client (API key stays strictly on the server)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- Real-Time Collaborative Workspace Server State ---
interface CollaboratorPresence {
  clientId: string;
  userId: string;
  name: string;
  color: string;
  activeSection: string;
  lastActiveAt: number;
}

interface RoomComment {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

interface RoomState {
  roomCode: string;
  title: string;
  content: string;
  linkedServices: string[];
  comments: RoomComment[];
  updatedAt: string;
  clients: Map<WebSocket, CollaboratorPresence>;
}

const rooms = new Map<string, RoomState>();

const PRESENCE_COLORS = [
  '#2563EB',
  '#0D9488',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#059669',
];

function getOrCreateRoom(roomCode: string, initialTitle?: string, initialContent?: string): RoomState {
  const normalized = roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'ORBIT-TEAM';
  let room = rooms.get(normalized);
  if (!room) {
    room = {
      roomCode: normalized,
      title: initialTitle?.slice(0, 160) || `Team Workspace ${normalized}`,
      content:
        initialContent?.slice(0, 80000) ||
        `# ${initialTitle || `Project Room ${normalized}`}\n\n## Objectives\n- Align deliverables across Docs, Calendar, and Meet\n- Attach key route logistics from Google Maps\n\n## Live Team Notes\nStart typing to collaborate in real time across connected devices.`,
      linkedServices: ['docs', 'meet', 'drive', 'maps'],
      comments: [],
      updatedAt: new Date().toISOString(),
      clients: new Map(),
    };
    rooms.set(normalized, room);
  }
  return room;
}

function broadcastRoom(room: RoomState, payload: unknown, exclude?: WebSocket) {
  const msg = JSON.stringify(payload);
  for (const [ws] of room.clients) {
    if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function getPresenceList(room: RoomState): CollaboratorPresence[] {
  return Array.from(room.clients.values());
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseReadableGeminiError(error: unknown): { statusCode: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let extractedMessage = raw;
  let extractedCode: number | undefined;
  let extractedStatus = '';

  try {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      if (parsed?.error) {
        extractedMessage = String(parsed.error.message || extractedMessage);
        extractedCode = typeof parsed.error.code === 'number' ? parsed.error.code : undefined;
        extractedStatus = String(parsed.error.status || '');
      }
    }
  } catch {
    // Keep raw string when not JSON
  }

  const combined = `${extractedCode ?? ''} ${extractedStatus} ${extractedMessage}`.toUpperCase();

  if (combined.includes('API_KEY') || combined.includes('PERMISSION_DENIED')) {
    return {
      statusCode: 403,
      message: 'Workflow Intelligence could not authenticate with Gemini. Check the server API key configuration.',
    };
  }
  if (
    extractedCode === 503 ||
    combined.includes('UNAVAILABLE') ||
    combined.includes('HIGH DEMAND') ||
    combined.includes('OVERLOADED')
  ) {
    return {
      statusCode: 503,
      message:
        'Gemini is experiencing a brief traffic spike right now. Wait a few seconds and tap Try Again.',
    };
  }
  if (extractedCode === 429 || combined.includes('RESOURCE_EXHAUSTED') || combined.includes('429')) {
    return {
      statusCode: 429,
      message: 'Workflow scan rate limit reached for the moment. Please try again in a minute.',
    };
  }
  return {
    statusCode: 500,
    message:
      extractedMessage && !extractedMessage.trim().startsWith('{')
        ? extractedMessage.slice(0, 220)
        : 'Unable to complete workflow analysis right now. Please try again.',
  };
}

function isRetryableGeminiError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toUpperCase();
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('OVERLOADED') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
}

let hydrogenCooldownUntil = 0;

async function generateWorkflowInsightsWithRetry(
  ai: GoogleGenAI,
  prompt: string,
  config: Record<string, unknown>
) {
  const now = Date.now();
  const attempts: Array<{ model: string; delayBeforeMs: number }> =
    now < hydrogenCooldownUntil
      ? [
          { model: 'gemini-3.1-flash-lite', delayBeforeMs: 0 },
          { model: 'gemini-3.1-flash-lite', delayBeforeMs: 900 },
        ]
      : [
          { model: 'gemini-4-hydrogen', delayBeforeMs: 0 },
          { model: 'gemini-3.1-flash-lite', delayBeforeMs: 250 },
          { model: 'gemini-3.1-flash-lite', delayBeforeMs: 1000 },
        ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      const requestConfig =
        attempt.model === 'gemini-4-hydrogen'
          ? { ...config, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : config;
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: prompt,
        config: requestConfig,
      });
      return { response, modelUsed: attempt.model };
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
      if (attempt.model === 'gemini-4-hydrogen') {
        hydrogenCooldownUntil = Date.now() + 60_000;
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // ML Cross-Purpose Repurpose Alert Scanner & Smarter Workflow Engine
  app.post('/api/ai/workflow-insights', async (req, res) => {
    try {
      const {
        focusQuery = '',
        documents = [],
        pinnedServices = [],
        workspaces = [],
        savedPlaces = [],
      } = req.body ?? {};

      const ai = getGeminiClient();

      const sanitizedDocs = Array.isArray(documents)
        ? documents.slice(0, 8).map((d: any) => ({
            id: String(d?.id ?? '').slice(0, 64),
            title: String(d?.title ?? '').slice(0, 120),
            serviceType: String(d?.serviceType ?? 'docs').slice(0, 32),
            category: String(d?.category ?? 'General').slice(0, 40),
            snippet: String(d?.content ?? '').slice(0, 500),
            offlinePinned: Boolean(d?.offlinePinned),
          }))
        : [];

      const sanitizedWorkspaces = Array.isArray(workspaces)
        ? workspaces.slice(0, 4).map((w: any) => ({
            roomCode: String(w?.roomCode ?? '').slice(0, 24),
            title: String(w?.title ?? '').slice(0, 120),
            snippet: String(w?.content ?? '').slice(0, 400),
          }))
        : [];

      const sanitizedPinned = Array.isArray(pinnedServices)
        ? pinnedServices.slice(0, 12).map((s: any) => String(s).slice(0, 40))
        : [];

      const sanitizedPlaces = Array.isArray(savedPlaces)
        ? savedPlaces.slice(0, 6).map((p: any) => String(p?.label ?? '').slice(0, 60))
        : [];

      const prompt = `Analyze this user's Google Services Hub context and return:
1. "repurposeAlerts": 3 to 4 high-signal alerts telling the user when an existing document, workspace note, saved location, or Google tool they are using could be repurposed or used for something else across Google's ecosystem (AI Tools: Gemini, NotebookLM, AI Studio, Whisk; Communication: Gmail, Meet, Chat; Productivity: Drive, Docs, Sheets, Slides, Calendar, Keep, Tasks, Google Maps; Creative: Photos, YouTube Studio, Vids, Earth; Media: YouTube, YouTube Music; Google Labs: Flow/VideoFX, ImageFX, MusicFX, Illuminate, Learn About, Stitch, Mixboard; Under-the-Radar Google Tools: Google Scholar, Dataset Search, Google Patents, Books Ngram Viewer, Public Data Explorer, Google Colab, Fact Check Explorer, Google Takeout, Google Alerts, Google Trends, Google My Maps, PageSpeed Insights; Cloud & Developer: Google Cloud Console, Firebase Console, Firebase Studio, Search Console, Google Analytics, Looker Studio; Everyday & Smart Home: Google Home, Google Flights, Google Translate, Google Travel, Google Wallet).
2. "workflowSuggestions": 3 concrete multi-step smarter workflows chaining 2 to 4 Google services tailored to their documents and request.

User Focus Prompt: ${String(focusQuery).slice(0, 500) || 'General productivity & cross-service optimization across my active Google hub'}
Pinned Services: ${JSON.stringify(sanitizedPinned)}
Offline Vault Documents: ${JSON.stringify(sanitizedDocs)}
Team Workspaces: ${JSON.stringify(sanitizedWorkspaces)}
Saved Place Labels: ${JSON.stringify(sanitizedPlaces)}

Make every alert specific to the actual document titles, snippets, or pinned services above. Keep copy crisp, practical, and free of buzzwords. Include a ready-to-use "templateBody" (concise markdown) that the user can immediately save into their Offline Vault or push to a Team Workspace when they click Apply.`;

      const { response, modelUsed } = await generateWorkflowInsightsWithRetry(ai, prompt, {
        systemInstruction:
          'You are Orbit Workflow Intelligence, an ML workflow optimizer for Google services. You detect cross-purpose opportunities where a document, note, location, or service can be reused in another Google app to save time. Return strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            repurposeAlerts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  sourceAsset: { type: Type.STRING },
                  sourceService: { type: Type.STRING },
                  targetServiceId: { type: Type.STRING },
                  targetServiceName: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  impactSummary: { type: Type.STRING },
                  actionLabel: { type: Type.STRING },
                  templateTitle: { type: Type.STRING },
                  templateBody: { type: Type.STRING },
                },
                required: [
                  'id',
                  'headline',
                  'sourceAsset',
                  'sourceService',
                  'targetServiceId',
                  'targetServiceName',
                  'reason',
                  'impactSummary',
                  'actionLabel',
                  'templateTitle',
                  'templateBody',
                ],
              },
            },
            workflowSuggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  estimatedTimeSaved: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        serviceId: { type: Type.STRING },
                        serviceName: { type: Type.STRING },
                        instruction: { type: Type.STRING },
                      },
                      required: ['serviceId', 'serviceName', 'instruction'],
                    },
                  },
                },
                required: ['id', 'title', 'summary', 'estimatedTimeSaved', 'steps'],
              },
            },
          },
          required: ['repurposeAlerts', 'workflowSuggestions'],
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        repurposeAlerts: Array.isArray(parsed.repurposeAlerts) ? parsed.repurposeAlerts : [],
        workflowSuggestions: Array.isArray(parsed.workflowSuggestions) ? parsed.workflowSuggestions : [],
        generatedAt: new Date().toISOString(),
        modelUsed,
      });
    } catch (error: unknown) {
      const { statusCode, message } = parseReadableGeminiError(error);
      console.error('Gemini workflow-insights error:', statusCode, message);
      res.status(statusCode).json({ error: message });
    }
  });

  const server = http.createServer(app);

  // Attach real-time WebSocket server in noServer mode so non-/ws upgrades are never prematurely destroyed
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const pathname = new URL(request.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore malformed upgrade paths
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    let currentRoom: RoomState | null = null;
    const clientId = `c_${Math.random().toString(36).slice(2, 10)}`;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'room:join') {
          const roomCode = String(msg.roomCode || 'ORBIT-TEAM');
          if (currentRoom) {
            currentRoom.clients.delete(ws);
            broadcastRoom(currentRoom, {
              type: 'presence:update',
              participants: getPresenceList(currentRoom),
            });
          }

          const room = getOrCreateRoom(roomCode, msg.initialTitle, msg.initialContent);
          currentRoom = room;
          const color = PRESENCE_COLORS[room.clients.size % PRESENCE_COLORS.length];
          const presence: CollaboratorPresence = {
            clientId,
            userId: String(msg.userId || clientId).slice(0, 128),
            name: String(msg.userName || 'Team Member').slice(0, 60),
            color,
            activeSection: 'Editor',
            lastActiveAt: Date.now(),
          };
          room.clients.set(ws, presence);

          // Send authoritative initial state to joining client
          ws.send(
            JSON.stringify({
              type: 'room:init',
              clientId,
              roomCode: room.roomCode,
              title: room.title,
              content: room.content,
              linkedServices: room.linkedServices,
              comments: room.comments,
              updatedAt: room.updatedAt,
              participants: getPresenceList(room),
            })
          );

          // Broadcast updated presence to other room members
          broadcastRoom(
            room,
            {
              type: 'presence:update',
              participants: getPresenceList(room),
            },
            ws
          );
          return;
        }

        if (!currentRoom) return;

        if (msg.type === 'doc:update') {
          if (typeof msg.title === 'string') {
            currentRoom.title = msg.title.slice(0, 160);
          }
          if (typeof msg.content === 'string') {
            currentRoom.content = msg.content.slice(0, 80000);
          }
          if (Array.isArray(msg.linkedServices)) {
            currentRoom.linkedServices = msg.linkedServices
              .slice(0, 8)
              .map((s: unknown) => String(s).slice(0, 40));
          }
          currentRoom.updatedAt = new Date().toISOString();

          const sender = currentRoom.clients.get(ws);
          if (sender) {
            sender.lastActiveAt = Date.now();
            sender.activeSection = typeof msg.section === 'string' ? msg.section.slice(0, 40) : 'Editing';
          }

          broadcastRoom(
            currentRoom,
            {
              type: 'doc:update',
              clientId,
              editorName: sender?.name ?? 'Collaborator',
              title: currentRoom.title,
              content: currentRoom.content,
              linkedServices: currentRoom.linkedServices,
              updatedAt: currentRoom.updatedAt,
            },
            ws
          );
          return;
        }

        if (msg.type === 'cursor:update') {
          const sender = currentRoom.clients.get(ws);
          if (sender) {
            sender.activeSection = String(msg.section || 'Viewing').slice(0, 40);
            sender.lastActiveAt = Date.now();
            broadcastRoom(currentRoom, {
              type: 'presence:update',
              participants: getPresenceList(currentRoom),
            });
          }
          return;
        }

        if (msg.type === 'comment:add') {
          const id = String(msg.id || `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          // Idempotent create guard
          if (currentRoom.comments.some((c) => c.id === id)) return;
          const body = String(msg.body || '').trim().slice(0, 2000);
          if (!body) return;

          const sender = currentRoom.clients.get(ws);
          const comment: RoomComment = {
            id,
            authorId: sender?.userId || clientId,
            authorName: String(msg.authorName || sender?.name || 'Team Member').slice(0, 120),
            body,
            createdAt: new Date().toISOString(),
          };
          currentRoom.comments.push(comment);
          if (currentRoom.comments.length > 100) {
            currentRoom.comments = currentRoom.comments.slice(-100);
          }

          broadcastRoom(currentRoom, {
            type: 'comment:created',
            comment,
          });
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        currentRoom.clients.delete(ws);
        broadcastRoom(currentRoom, {
          type: 'presence:update',
          participants: getPresenceList(currentRoom),
        });
        currentRoom = null;
      }
    });
  });

  if (!isProd) {
    if (process.env.DISABLE_HMR === 'true') {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = url.slice(pathname.length);
  return pathname + (search.includes('?') ? search + '&' + queryToInject : '?' + queryToInject + search);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Orbit server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Orbit server:', err);
  process.exit(1);
});
