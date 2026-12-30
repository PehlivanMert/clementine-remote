import {
  PlayerStatus,
  PlaylistInfo,
  TrackMetadata,
  AlbumCard,
  RadioStation,
  QueueState,
  PagedResponse,
  SearchResults,
  SystemInfo,
  LyricsResponse,
  SleepTimerStatus,
  PlayType,
} from './types';

const TOKEN_KEY = 'feishin_token';
const LEGACY_TOKEN_KEY = 'clementine_token';

export const getStoredToken = (): string | null => {
  const cur = localStorage.getItem(TOKEN_KEY);
  if (cur) return cur;
  const legacy = localStorage.getItem(LEGACY_TOKEN_KEY);
  if (legacy) {
    localStorage.setItem(TOKEN_KEY, legacy);
    return legacy;
  }
  return null;
};

export const setStoredToken = (token: string) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
};

export const clearStoredToken = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
};

export const getApiUrl = (endpoint: string): string => {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  return endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
};

const apiFetch = async (endpoint: string, options: RequestInit = {}): Promise<Response> => {
  return fetch(getApiUrl(endpoint), {
    credentials: 'same-origin',
    ...options,
  });
};

const getHeaders = () => {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

const handleResponse = async (res: Response) => {
  if (res.status === 401) {
    clearStoredToken();
    window.dispatchEvent(new Event('auth_required'));
    throw new Error('Authentication required');
  }
  if (!res.ok) {
    const error = await res.text();
    throw new Error(error || `HTTP error ${res.status}`);
  }
  return res.json();
};

export const api = {
  getArtworkUrl: (url: string | null | undefined): string | null => {
    if (!url) return null;
    return getApiUrl(url);
  },

  // Auth
  login: async (password: string) => {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await handleResponse(res);
    if (data.token) {
      setStoredToken(data.token);
    }
    return data;
  },

  checkAuth: async () => {
    const res = await apiFetch('/api/auth/status', { headers: getHeaders() });
    return handleResponse(res);
  },

  logout: async () => {
    const headers = getHeaders();
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', headers });
    } finally {
      clearStoredToken();
    }
  },

  // Player
  getStatus: async (): Promise<PlayerStatus> => {
    const res = await apiFetch('/api/player/status', { headers: getHeaders() });
    return handleResponse(res);
  },

  play: async () => {
    const res = await apiFetch('/api/player/play', { method: 'POST', headers: getHeaders() });
    return handleResponse(res);
  },

  pause: async () => {
    const res = await apiFetch('/api/player/pause', { method: 'POST', headers: getHeaders() });
    return handleResponse(res);
  },

  playPause: async () => {
    const res = await apiFetch('/api/player/play_pause', { method: 'POST', headers: getHeaders() });
    return handleResponse(res);
  },

  next: async () => {
    const res = await apiFetch('/api/player/next', { method: 'POST', headers: getHeaders() });
    return handleResponse(res);
  },

  previous: async () => {
    const res = await apiFetch('/api/player/previous', { method: 'POST', headers: getHeaders() });
    return handleResponse(res);
  },

  setVolume: async (volume: number) => {
    const res = await apiFetch('/api/player/volume', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ volume }),
    });
    return handleResponse(res);
  },

  seek: async (position: number) => {
    const res = await apiFetch('/api/player/seek', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ position }),
    });
    return handleResponse(res);
  },

  setShuffle: async (mode?: number) => {
    const res = await apiFetch('/api/player/shuffle', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(mode !== undefined ? { mode } : {}),
    });
    return handleResponse(res);
  },

  setRepeat: async (mode?: number) => {
    const res = await apiFetch('/api/player/repeat', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(mode !== undefined ? { mode } : {}),
    });
    return handleResponse(res);
  },

  setFavorite: async (favorite: boolean, id?: string) => {
    const res = await apiFetch('/api/player/favorite', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ favorite, id }),
    });
    return handleResponse(res);
  },

  setRating: async (rating: number, id?: string) => {
    const res = await apiFetch('/api/player/rating', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ rating, id }),
    });
    return handleResponse(res);
  },

  startTrackRadio: async (id?: string, playType: PlayType = 'now') => {
    const res = await apiFetch('/api/player/track_radio', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ id, play_type: playType }),
    });
    return handleResponse(res);
  },

  getLyrics: async (artist?: string, title?: string, album?: string, duration?: number): Promise<LyricsResponse> => {
    const p = new URLSearchParams();
    if (artist) p.set('artist', artist);
    if (title) p.set('title', title);
    if (album) p.set('album', album);
    if (duration) p.set('duration', String(duration));
    const res = await apiFetch(`/api/player/lyrics?${p.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  getSleepTimer: async (): Promise<SleepTimerStatus> => {
    const res = await apiFetch('/api/player/sleep-timer', { headers: getHeaders() });
    return handleResponse(res);
  },

  startSleepTimer: async (params: { duration_minutes?: number; duration_seconds?: number; end_of_track?: boolean }): Promise<SleepTimerStatus> => {
    const res = await apiFetch('/api/player/sleep-timer', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(params),
    });
    return handleResponse(res);
  },

  cancelSleepTimer: async (): Promise<SleepTimerStatus> => {
    const res = await apiFetch('/api/player/sleep-timer', {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // Queue
  getQueue: async (): Promise<QueueState> => {
    const res = await apiFetch('/api/queue/', { headers: getHeaders() });
    return handleResponse(res);
  },

  queueJump: async (uniqueId: string) => {
    const res = await apiFetch('/api/queue/jump', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ unique_id: uniqueId }),
    });
    return handleResponse(res);
  },

  queueRemove: async (uniqueId: string) => {
    const res = await apiFetch('/api/queue/remove', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ unique_id: uniqueId }),
    });
    return handleResponse(res);
  },

  queueReorder: async (uniqueId: string, targetUniqueId: string, edge: 'top' | 'bottom' = 'top') => {
    const res = await apiFetch('/api/queue/reorder', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ unique_id: uniqueId, target_unique_id: targetUniqueId, edge }),
    });
    return handleResponse(res);
  },

  queueClear: async () => {
    const res = await apiFetch('/api/queue/clear', { method: 'POST', headers: getHeaders() });
    return handleResponse(res);
  },

  // Playlists
  getPlaylists: async (startIndex = 0, limit = 100, q = ''): Promise<PagedResponse<PlaylistInfo>> => {
    const p = new URLSearchParams({ start_index: String(startIndex), limit: String(limit), q });
    const res = await apiFetch(`/api/playlist/?${p.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  playPlaylist: async (id: string, playType: PlayType = 'now') => {
    const res = await apiFetch('/api/playlist/play', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ id, play_type: playType }),
    });
    return handleResponse(res);
  },

  addToPlaylist: async (playlistId: string, songId: string) => {
    const res = await apiFetch('/api/playlist/add_song', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ playlist_id: playlistId, song_id: songId }),
    });
    return handleResponse(res);
  },

  // Library (Feishin live browse)
  getAlbums: async (startIndex = 0, limit = 60, q = ''): Promise<PagedResponse<AlbumCard>> => {
    const p = new URLSearchParams({ start_index: String(startIndex), limit: String(limit), q });
    const res = await apiFetch(`/api/library/albums?${p.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  getTracks: async (startIndex = 0, limit = 60, q = ''): Promise<PagedResponse<TrackMetadata>> => {
    const p = new URLSearchParams({ start_index: String(startIndex), limit: String(limit), q });
    const res = await apiFetch(`/api/library/tracks?${p.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  playAlbum: async (id: string, playType: PlayType = 'now') => {
    const res = await apiFetch('/api/library/play_album', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ id, play_type: playType }),
    });
    return handleResponse(res);
  },

  playTrack: async (id: string, playType: PlayType = 'now') => {
    const res = await apiFetch('/api/library/play_track', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ id, play_type: playType }),
    });
    return handleResponse(res);
  },

  playTrackRadio: async (id: string, playType: PlayType = 'now') => {
    const res = await apiFetch('/api/library/play_track_radio', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ id, play_type: playType }),
    });
    return handleResponse(res);
  },

  // Radio
  getRadios: async (startIndex = 0, limit = 50, q = ''): Promise<PagedResponse<RadioStation>> => {
    const p = new URLSearchParams({ start_index: String(startIndex), limit: String(limit), q });
    const res = await apiFetch(`/api/radio/?${p.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  playRadio: async (id: string) => {
    const res = await apiFetch('/api/radio/play', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ id }),
    });
    return handleResponse(res);
  },

  // Search
  search: async (query: string, limit = 25): Promise<SearchResults> => {
    const p = new URLSearchParams({ q: query, limit: String(limit) });
    const res = await apiFetch(`/api/library/search?${p.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  // System
  getSystemInfo: async (): Promise<SystemInfo> => {
    const res = await apiFetch('/api/system/info', { headers: getHeaders() });
    return handleResponse(res);
  },
};
