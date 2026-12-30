import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LibraryView } from '../components/LibraryView';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    getPlaylists: vi.fn(),
    getAlbums: vi.fn(),
    getTracks: vi.fn(),
    getRadios: vi.fn(),
    playPlaylist: vi.fn(),
    playAlbum: vi.fn(),
    playTrack: vi.fn(),
    playRadio: vi.fn(),
    addToPlaylist: vi.fn(),
  },
  getApiUrl: (url: string) => url,
}));

describe('LibraryView (Feishin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.getPlaylists as any).mockResolvedValue({
      has_more: false,
      items: [{ id: 'pl-1', name: 'Mistik Uyku', song_count: 40, duration: 9000, pretty_duration: '2:30:00', has_art: false }],
    });
    (api.getRadios as any).mockResolvedValue({
      has_more: false,
      items: [{ id: 'r-1', name: 'Radio Paradise Mellow', has_art: false }],
    });
  });

  it('renders playlists and plays radio stations', async () => {
    render(<LibraryView />);
    await waitFor(() => expect(screen.getByText('Mistik Uyku')).toBeInTheDocument());

    fireEvent.click(screen.getByTitle('Karışık Çal'));
    expect(api.playPlaylist).toHaveBeenCalledWith('pl-1', 'shuffle');

    fireEvent.click(screen.getByRole('button', { name: 'Radyo' }));
    await waitFor(() => expect(screen.getByText('Radio Paradise Mellow')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Radio Paradise Mellow'));
    expect(api.playRadio).toHaveBeenCalledWith('r-1');
  });
});
