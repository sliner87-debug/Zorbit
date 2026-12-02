import {
  WorkspaceCalendarEvent,
  WorkspaceDriveFile,
  WorkspaceFeedData,
  WorkspaceGmailThread,
  WorkspaceTaskItem,
} from '../types';

export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Your Google Workspace session expired. Sign in again to refresh.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

async function workspaceFetch<T>(url: string, accessToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (response.status === 401) {
    throw new WorkspaceAuthExpiredError();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data?.error?.message || `Request failed (${response.status})`;
    throw new Error(detail);
  }
  return data as T;
}

function getHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  target: string
): string {
  if (!Array.isArray(headers)) return '';
  const match = headers.find((h) => h.name?.toLowerCase() === target.toLowerCase());
  return match?.value ?? '';
}

function cleanSenderName(rawFrom: string): string {
  if (!rawFrom) return 'Unknown sender';
  const match = rawFrom.match(/^"?([^"<]+)"?\s*<.+>$/);
  return match ? match[1].trim() : rawFrom.replace(/[<>]/g, '').trim();
}

export async function fetchUpcomingCalendarEvents(
  accessToken: string
): Promise<WorkspaceCalendarEvent[]> {
  const timeMin = encodeURIComponent(new Date().toISOString());
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&singleEvents=true&orderBy=startTime&maxResults=6`;
  const data = await workspaceFetch<{ items?: any[] }>(url, accessToken);
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((ev) => ({
    id: String(ev.id || Math.random()),
    summary: String(ev.summary || '(Untitled event)'),
    startIso: String(ev.start?.dateTime || ev.start?.date || ''),
    endIso: ev.end?.dateTime || ev.end?.date,
    location: typeof ev.location === 'string' ? ev.location : undefined,
    hangoutLink: typeof ev.hangoutLink === 'string' ? ev.hangoutLink : undefined,
    htmlLink: typeof ev.htmlLink === 'string' ? ev.htmlLink : undefined,
    isAllDay: Boolean(ev.start?.date && !ev.start?.dateTime),
  }));
}

export async function fetchPriorityGmailThreads(
  accessToken: string
): Promise<WorkspaceGmailThread[]> {
  const listUrl =
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?q=in:inbox&maxResults=5';
  const listData = await workspaceFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    listUrl,
    accessToken
  );
  const messageRefs = Array.isArray(listData.messages) ? listData.messages.slice(0, 5) : [];
  if (messageRefs.length === 0) return [];

  const detailed = await Promise.all(
    messageRefs.map(async (ref) => {
      const detailUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
        ref.id
      )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`;
      const msg = await workspaceFetch<any>(detailUrl, accessToken);
      const headers = msg?.payload?.headers;
      const labelIds: string[] = Array.isArray(msg?.labelIds) ? msg.labelIds : [];
      return {
        id: String(msg.id || ref.id),
        threadId: String(msg.threadId || ref.threadId),
        subject: getHeader(headers, 'Subject') || '(No subject)',
        from: cleanSenderName(getHeader(headers, 'From')),
        date: getHeader(headers, 'Date'),
        snippet: String(msg.snippet || ''),
        unread: labelIds.includes('UNREAD'),
        url: `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(ref.threadId || ref.id)}`,
      } satisfies WorkspaceGmailThread;
    })
  );

  return detailed;
}

export async function fetchRecentDriveFiles(accessToken: string): Promise<WorkspaceDriveFile[]> {
  const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime,webViewLink)');
  const q = encodeURIComponent('trashed=false');
  const url = `https://www.googleapis.com/drive/v3/files?pageSize=6&orderBy=modifiedTime%20desc&q=${q}&fields=${fields}`;
  const data = await workspaceFetch<{ files?: any[] }>(url, accessToken);
  const files = Array.isArray(data.files) ? data.files : [];
  return files.map((file) => ({
    id: String(file.id),
    name: String(file.name || 'Untitled file'),
    mimeType: String(file.mimeType || 'application/octet-stream'),
    modifiedTime: String(file.modifiedTime || ''),
    webViewLink: String(
      file.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`
    ),
  }));
}

export async function fetchOpenGoogleTasks(accessToken: string): Promise<WorkspaceTaskItem[]> {
  const listsUrl = 'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=3';
  const listsData = await workspaceFetch<{ items?: Array<{ id: string; title?: string }> }>(
    listsUrl,
    accessToken
  );
  const lists = Array.isArray(listsData.items) ? listsData.items.slice(0, 2) : [];
  if (lists.length === 0) return [];

  const allTasks: WorkspaceTaskItem[] = [];
  for (const list of lists) {
    const tasksUrl = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      list.id
    )}/tasks?showCompleted=false&showHidden=false&maxResults=6`;
    const taskData = await workspaceFetch<{ items?: any[] }>(tasksUrl, accessToken);
    const items = Array.isArray(taskData.items) ? taskData.items : [];
    for (const t of items) {
      if (!t?.title || t.status === 'completed') continue;
      allTasks.push({
        id: String(t.id),
        listTitle: String(list.title || 'My Tasks'),
        title: String(t.title),
        notes: typeof t.notes === 'string' ? t.notes : undefined,
        due: typeof t.due === 'string' ? t.due : undefined,
      });
    }
  }
  return allTasks.slice(0, 8);
}

export async function fetchFullWorkspaceFeed(accessToken: string): Promise<WorkspaceFeedData> {
  const errors: WorkspaceFeedData['errors'] = {};

  const [calRes, gmailRes, driveRes, tasksRes] = await Promise.allSettled([
    fetchUpcomingCalendarEvents(accessToken),
    fetchPriorityGmailThreads(accessToken),
    fetchRecentDriveFiles(accessToken),
    fetchOpenGoogleTasks(accessToken),
  ]);

  // If any call returned 401 auth expired, rethrow immediately so UI can prompt re-auth
  for (const res of [calRes, gmailRes, driveRes, tasksRes]) {
    if (res.status === 'rejected' && res.reason instanceof WorkspaceAuthExpiredError) {
      throw res.reason;
    }
  }

  const events = calRes.status === 'fulfilled' ? calRes.value : [];
  if (calRes.status === 'rejected') {
    errors.calendar = calRes.reason instanceof Error ? calRes.reason.message : 'Unable to load Calendar';
  }

  const emails = gmailRes.status === 'fulfilled' ? gmailRes.value : [];
  if (gmailRes.status === 'rejected') {
    errors.gmail = gmailRes.reason instanceof Error ? gmailRes.reason.message : 'Unable to load Gmail';
  }

  const files = driveRes.status === 'fulfilled' ? driveRes.value : [];
  if (driveRes.status === 'rejected') {
    errors.drive = driveRes.reason instanceof Error ? driveRes.reason.message : 'Unable to load Drive';
  }

  const tasks = tasksRes.status === 'fulfilled' ? tasksRes.value : [];
  if (tasksRes.status === 'rejected') {
    errors.tasks = tasksRes.reason instanceof Error ? tasksRes.reason.message : 'Unable to load Tasks';
  }

  return {
    events,
    emails,
    files,
    tasks,
    fetchedAtIso: new Date().toISOString(),
    errors,
  };
}
