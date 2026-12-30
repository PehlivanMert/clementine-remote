export interface TrackMetadata {
  id?: string;
  unique_id?: string;
  index: number;
  title: string;
  artist: string;
  album: string;
  albumartist?: string;
  track?: number;
  disc?: number;
  length: number; // seconds
  pretty_length: string;
  year?: string;
  genre?: string;
  is_local: boolean;
  filename?: string;
  url?: string;
  has_art?: boolean;
  art_url?: string | null;
  audio_format?: string;
  bit_depth?: number;
  sample_rate?: number;
  bit_rate?: number;
  is_hi_res?: boolean;
  user_favorite?: boolean;
  user_rating?: number | null;
  play_count?: number | null;
  server_type?: string | null;
  album_id?: string | null;
  context_playlist_id?: string | null;
}

export interface LyricsLine {
  time: number;
  text: string;
}

export interface LyricsResponse {
  synced: boolean;
  lines: LyricsLine[];
  plain: string;
  source: string;
}

export interface SleepTimerStatus {
  active: boolean;
  remaining_seconds: number;
  initial_volume: number;
  is_fading: boolean;
}

export interface PlayerStatus {
  state: 'Playing' | 'Paused' | 'Stopped' | 'Idle';
  current_track: TrackMetadata | null;
  position: number;
  duration: number;
  volume: number;
  repeat_mode: number; // 0: Off, 1: One, 3: All
  repeat_label?: 'none' | 'one' | 'all' | string;
  shuffle_mode: number; // 0: Off, 1: On
  shuffle?: boolean;
  feishin_connected: boolean;
  feishin_version: string;
  radio_active?: boolean;
  accent_color?: { dark?: string; light?: string } | null;
  confirm_queue_changes?: boolean;
}

export interface QueueItem {
  id: string;
  unique_id: string;
  index: number;
  title: string;
  artist: string;
  album: string;
  length: number;
  pretty_length: string;
  has_art: boolean;
  art_url?: string | null;
  is_current: boolean;
}

export interface QueueState {
  current_unique_id: string | null;
  items: QueueItem[];
}

export interface PlaylistInfo {
  id: string;
  name: string;
  song_count: number;
  duration: number;
  pretty_duration: string;
  has_art: boolean;
  art_url?: string | null;
}

export interface AlbumCard {
  id: string;
  name: string;
  artist: string;
  song_count: number;
  duration: number;
  year?: string | null;
  has_art: boolean;
  art_url?: string | null;
}

export interface RadioStation {
  id: string;
  name: string;
  homepage_url?: string | null;
  has_art: boolean;
  art_url?: string | null;
}

export type PlayType = 'now' | 'next' | 'last' | 'shuffle' | 'nextShuffle' | 'lastShuffle';

export interface PagedResponse<T> {
  has_more: boolean;
  items: T[];
  status?: { isActive?: boolean };
}

export interface SearchResults {
  query: string;
  tracks: TrackMetadata[];
  albums: AlbumCard[];
  playlists: PlaylistInfo[];
  radios: RadioStation[];
}

export interface SystemInfo {
  server_name: string;
  version: string;
  lan_ip: string;
  server_port: number;
  iphone_url: string;
  public_url?: string;
  feishin_connected: boolean;
  feishin_version: string;
  feishin_port: number;
  auto_open_browser: boolean;
  radio_active?: boolean;
  queue_count?: number;
  playlists_count?: number;
  albums_count?: number;
  tracks_count?: number;
}
