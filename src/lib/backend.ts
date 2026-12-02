type QueryFilter = { field: string; op: string; value: unknown };
type QueryResult<T = any> = { data: T; error: Error | null; count?: number | null };

const D1_MEDIA_LIMIT = 1_400_000;

async function optimizeImageForD1(file: File | Blob): Promise<{ file: Blob; extension: string } | null> {
  if (!file.type.startsWith('image/')) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use a JPEG, PNG, or WebP image.');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser cannot optimize the selected image.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.74, 0.66, 0.58, 0.5]) {
      const result = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      if (result && result.size <= D1_MEDIA_LIMIT) return { file: result, extension: 'webp' };
    }
    throw new Error('Image is still too large after WebP compression. Choose a smaller image.');
  } finally {
    bitmap.close();
  }
}

async function optimizeVideoForD1(file: File | Blob): Promise<{ file: Blob; extension: string }> {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('This browser cannot optimize video uploads. Try a current version of Chrome, Edge, or Firefox.');
  }
  const supportedMime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type));
  if (!supportedMime) throw new Error('This browser does not support WebM video compression.');

  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  video.volume = 0;
  video.src = sourceUrl;
  const captureStreams: MediaStream[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('The selected video could not be decoded.'));
      video.load();
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 45) {
      throw new Error('Choose a video clip that is 45 seconds or shorter so it can be optimized for fast delivery.');
    }

    const scale = Math.min(1, 1280 / video.videoWidth, 720 / video.videoHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser cannot prepare the video for upload.');
    const videoStream = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
    const canvasStream = canvas.captureStream(24);
    const stream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...(videoStream?.getAudioTracks() || []),
    ]);
    captureStreams.push(stream, ...(videoStream ? [videoStream, canvasStream] : [canvasStream]));
    const targetBitrate = Math.max(90_000, Math.min(420_000, Math.floor((D1_MEDIA_LIMIT * 8 * 0.78) / video.duration)));

    const recordAtBitrate = (bitrate: number) => new Promise<Blob>((resolve, reject) => {
      const chunks: BlobPart[] = [];
      let frame = 0;
      let stopped = false;
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: bitrate });
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Could not start video compression.'));
        return;
      }
      const stop = () => {
        if (stopped) return;
        stopped = true;
        cancelAnimationFrame(frame);
        if (recorder.state !== 'inactive') recorder.stop();
      };
      const drawFrame = () => {
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.ended) {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
        if (!video.ended && !video.paused) frame = requestAnimationFrame(drawFrame);
      };
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => { stop(); reject(new Error('Video compression failed. Please try another video.')); };
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      video.onended = stop;
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        recorder.start(1000);
        frame = requestAnimationFrame(drawFrame);
        video.play().catch(() => { stop(); reject(new Error('Could not play the selected video for compression.')); });
      } catch (error) {
        stop();
        reject(error instanceof Error ? error : new Error('Video compression failed.'));
      }
    });

    for (const bitrate of [targetBitrate, Math.floor(targetBitrate * 0.62)]) {
      if (video.currentTime > 0 || video.ended) {
        video.pause();
        await new Promise<void>((resolve) => {
          video.addEventListener('seeked', () => resolve(), { once: true });
          video.currentTime = 0;
        });
      }
      const optimized = await recordAtBitrate(bitrate);
      if (optimized.size <= D1_MEDIA_LIMIT) return { file: optimized, extension: 'webm' };
    }
    throw new Error('This video is still too large after compression. Choose a shorter clip.');
  } finally {
    video.pause();
    captureStreams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
    URL.revokeObjectURL(sourceUrl);
  }
}

async function optimizeMediaForD1(file: File | Blob): Promise<{ file: Blob; extension: string }> {
  if (file.type.startsWith('image/')) {
    const optimized = await optimizeImageForD1(file);
    if (optimized) return optimized;
  }
  if (file.type.startsWith('video/')) return optimizeVideoForD1(file);
  throw new Error('Choose an image or video file to upload.');
}

class DataQuery implements PromiseLike<QueryResult> {
  private method = 'GET';
  private body: unknown;
  private filters: QueryFilter[] = [];
  private orderBy?: string;
  private limitValue?: number;
  private offsetValue?: number;
  private singleRow: 'one' | 'maybe' | null = null;
  private selected = false;
  private countRequested = false;
  constructor(private table: string) {}
  select(_columns = '*', options?: { count?: string }) { this.selected = true; this.countRequested = options?.count === 'exact'; return this; }
  eq(field: string, value: unknown) { this.filters.push({ field, op: 'eq', value }); return this; }
  neq(field: string, value: unknown) { this.filters.push({ field, op: 'neq', value }); return this; }
  gte(field: string, value: unknown) { this.filters.push({ field, op: 'gte', value }); return this; }
  lte(field: string, value: unknown) { this.filters.push({ field, op: 'lte', value }); return this; }
  gt(field: string, value: unknown) { this.filters.push({ field, op: 'gt', value }); return this; }
  lt(field: string, value: unknown) { this.filters.push({ field, op: 'lt', value }); return this; }
  is(field: string, value: unknown) { this.filters.push({ field, op: 'is', value }); return this; }
  in(field: string, values: unknown[]) { this.filters.push({ field, op: 'in', value: values }); return this; }
  match(values: Record<string, unknown>) { for (const [field, value] of Object.entries(values)) this.eq(field, value); return this; }
  order(field: string, options?: { ascending?: boolean }) { this.orderBy = `${field}:${options?.ascending ? 'asc' : 'desc'}`; return this; }
  limit(value: number) { this.limitValue = value; return this; }
  range(from: number, to: number) { this.offsetValue = from; this.limitValue = to - from + 1; return this; }
  insert(value: unknown) { this.method = 'POST'; this.body = value; return this; }
  upsert(value: unknown, _options?: unknown) { this.method = 'POST'; this.body = value; return this; }
  update(value: unknown) { this.method = 'PATCH'; this.body = value; return this; }
  delete() { this.method = 'DELETE'; return this; }
  single() { this.singleRow = 'one'; return this; }
  maybeSingle() { this.singleRow = 'maybe'; return this; }
  then<TResult1 = QueryResult, TResult2 = never>(onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
  private async execute(): Promise<QueryResult> {
    try {
      const url = new URL(`/api/data/${encodeURIComponent(this.table)}`, window.location.origin);
      if (this.filters.length) url.searchParams.set('filters', JSON.stringify(this.filters));
      if (this.orderBy) url.searchParams.set('order', this.orderBy);
      if (this.limitValue !== undefined) url.searchParams.set('limit', String(this.limitValue));
      if (this.offsetValue !== undefined) url.searchParams.set('offset', String(this.offsetValue));
      const response = await fetch(url, {
        method: this.method,
        credentials: 'include',
        headers: this.method === 'GET' || this.method === 'DELETE' ? undefined : { 'Content-Type': 'application/json' },
        body: this.method === 'GET' || this.method === 'DELETE' ? undefined : JSON.stringify(this.body ?? {}),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) return { data: null, error: new Error(json?.error?.message || `Request failed (${response.status})`), count: null };
      let data = json.data ?? null;
      if (this.singleRow) {
        if (Array.isArray(data)) data = data[0] ?? null;
        if (this.singleRow === 'one' && !data) return { data: null, error: new Error('No matching row found.'), count: json.count ?? null };
      }
      return { data, error: null, count: this.countRequested ? (json.count ?? 0) : null };
    } catch (error) {
      return { data: null, error: error instanceof Error ? error : new Error(String(error)), count: null };
    }
  }
}

export type StaffRole = 'admin' | 'sales_agent' | 'sales_manager' | 'marketing_manager' | 'listing_manager' | 'content_manager';
export type ManagedUser = { id: string; email: string; full_name: string; phone: string | null; role: StaffRole; active: boolean; created_at: string; permissions: string[] };
export type ManagedUserInput = { email: string; full_name: string; phone?: string | null; role: StaffRole; password: string };
export type ManagedUserUpdate = { full_name?: string; phone?: string | null; role?: StaffRole; active?: boolean; password?: string };
type SessionUser = { id: string; email: string; full_name?: string; phone?: string | null; role?: string; permissions?: string[] };
type AuthSession = { user: SessionUser; expires_at?: number };
const authListeners = new Set<(event: string, session: AuthSession | null) => void>();
let currentSession: AuthSession | null = null;
async function readSession() {
  const response = await fetch('/api/auth/session', { credentials: 'include' });
  const json = await response.json();
  currentSession = json.user ? { user: json.user, expires_at: json.expires_at } : null;
  return currentSession;
}
function notifyAuth(event: string) { for (const listener of authListeners) listener(event, currentSession); }

export const backend = {
  from: (table: string) => new DataQuery(table),
  auth: {
    async getSession() {
      try { const session = await readSession(); return { data: { session }, error: null }; }
      catch (error) { return { data: { session: null }, error: error instanceof Error ? error : new Error(String(error)) }; }
    },
    async getUser() { const session = await readSession(); return { data: { user: session?.user ?? null }, error: null }; },
    onAuthStateChange(callback: (event: string, session: AuthSession | null) => void) {
      authListeners.add(callback);
      readSession().then((session) => callback('INITIAL_SESSION', session)).catch(() => callback('INITIAL_SESSION', null));
      return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const response = await fetch('/api/auth/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) return { data: { user: null, session: null }, error: new Error(json?.error?.message || 'Login failed.') };
      currentSession = { user: json.user, expires_at: json.expires_at };
      notifyAuth('SIGNED_IN');
      return { data: { user: json.user, session: currentSession }, error: null };
    },
    async signInWithOtp(_credentials?: { email?: string }) { return { error: new Error('Email sign-in links are not configured. Use your account password.') }; },
    async signOut() {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      currentSession = null; notifyAuth('SIGNED_OUT'); return { error: null };
    },
    async updateUser({ password, currentPassword }: { password?: string; currentPassword?: string }) {
      const response = await fetch('/api/auth/password', { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, current_password: currentPassword }) });
      const json = await response.json().catch(() => ({}));
      return response.ok ? { data: { user: currentSession?.user ?? null }, error: null } : { data: { user: null }, error: new Error(json?.error?.message || 'Could not update password.') };
    },
  },
  admin: {
    users: {
      async list() {
        try {
          const response = await fetch('/api/admin/users', { credentials: 'include', cache: 'no-store' });
          const json = await response.json().catch(() => ({}));
          return response.ok ? { data: (json.data || []) as ManagedUser[], error: null } : { data: null, error: new Error(json?.error?.message || 'Could not load staff accounts.') };
        } catch (error) { return { data: null, error: error instanceof Error ? error : new Error(String(error)) }; }
      },
      async create(input: ManagedUserInput) {
        try {
          const response = await fetch('/api/admin/users', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
          const json = await response.json().catch(() => ({}));
          return response.ok ? { data: json.data as ManagedUser, error: null } : { data: null, error: new Error(json?.error?.message || 'Could not create staff account.') };
        } catch (error) { return { data: null, error: error instanceof Error ? error : new Error(String(error)) }; }
      },
      async update(id: string, input: ManagedUserUpdate) {
        try {
          const response = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
          const json = await response.json().catch(() => ({}));
          return response.ok ? { data: json.data as ManagedUser, error: null } : { data: null, error: new Error(json?.error?.message || 'Could not update staff account.') };
        } catch (error) { return { data: null, error: error instanceof Error ? error : new Error(String(error)) }; }
      },
    },
  },
  storage: {
    from(bucket: string) {
      return {
        async upload(path: string, file: File | Blob, _options?: { cacheControl?: string; upsert?: boolean }) {
          try {
            const optimized = await optimizeMediaForD1(file);
            const uploadPath = `${path.replace(/\.[^/.]+$/, '')}.${optimized.extension}`;
            const uploadFile = optimized?.file ?? file;
            const form = new FormData(); form.append('file', uploadFile, uploadPath.split('/').pop() || 'upload');
            const response = await fetch(`/api/storage/${encodeURIComponent(bucket)}/${uploadPath.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', credentials: 'include', body: form });
            const json = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(json?.error?.message || 'Upload failed.');
            return { data: { ...json.data, fullPath: `${bucket}/${uploadPath}` }, error: null };
          } catch (error) { return { data: null, error: error instanceof Error ? error : new Error(String(error)) }; }
        },
        async remove(paths: string[]) {
          const response = await fetch(`/api/storage/${encodeURIComponent(bucket)}`, { method: 'DELETE', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths }) });
          const json = await response.json().catch(() => ({}));
          return response.ok ? { data: json.data ?? [], error: null } : { data: null, error: new Error(json?.error?.message || 'Could not delete files.') };
        },
        async list() { return { data: [], error: null }; },
        getPublicUrl(path: string) {
          const publicUrl = path.startsWith('/api/files/') || /^https?:\/\//.test(path)
            ? path
            : `/api/files/${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`;
          return { data: { publicUrl } };
        },
      };
    },
  },
  functions: {
    async invoke(name: string, options: { body?: unknown } = {}) {
      const response = await fetch(`/api/functions/${encodeURIComponent(name)}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options?.body ?? {}) });
      const data = await response.json().catch(() => ({}));
      return response.ok ? { data, error: null } : { data: null, error: new Error(data?.error || data?.message || 'Service unavailable.') };
    },
  },
  channel(_name: string) {
    const handlers: Array<{ table?: string; event?: string; callback: (payload: any) => void }> = [];
    let source: EventSource | null = null;
    const channel = {
      on(_kind: string, filter: { table?: string; event?: string; schema?: string }, callback: (payload: any) => void) {
        handlers.push({ table: filter?.table, event: filter?.event, callback });
        return channel;
      },
      subscribe() {
        source = new EventSource('/api/events', { withCredentials: true });
        source.addEventListener('change', (event) => {
          try {
            const change = JSON.parse((event as MessageEvent).data);
            for (const handler of handlers) {
              const tableMatches = !handler.table || handler.table === change.table;
              const eventMatches = !handler.event || handler.event === '*' || handler.event === change.event;
              if (tableMatches && eventMatches) {
                handler.callback({ eventType: change.event, new: change.new, old: null });
              }
            }
          } catch { /* Ignore malformed event payloads. */ }
        });
        return { unsubscribe: () => source?.close() };
      },
    };
    return channel;
  },
  async removeChannel(channel: { unsubscribe?: () => void }) { channel.unsubscribe?.(); },
};
