import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SearchView } from '../components/SearchView';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    search: vi.fn(),
    playTrack: vi.fn(),
    playAlbum: vi.fn(),
    playPlaylist: vi.fn(),
    playRadio: vi.fn(),
  },
  getApiUrl: (url: string) => url,
}));

describe('SearchView (Feishin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.search as any).mockResolvedValue({
      query: 'Pink',
      tracks: [{ id: 't1', index: 0, title: 'Comfortably Numb', artist: 'Pink Floyd', album: 'The Wall', length: 382, pretty_length: '6:22', is_local: true }],
      albums: [{ id: 'a1', name: 'The Wall', artist: 'Pink Floyd', song_count: 26, duration: 4800, has_art: false }],
      playlists: [],
      radios: [],
    });
  });

  it('debounces search and plays matching track', async () => {
    render(<SearchView />);
    fireEvent.change(screen.getByPlaceholderText(/Feishin'de parça/i), { target: { value: 'Pink' } });
    await waitFor(() => expect(screen.getByText('Comfortably Numb')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Comfortably Numb'));
    expect(api.playTrack).toHaveBeenCalledWith('t1', 'now');
  });
});
