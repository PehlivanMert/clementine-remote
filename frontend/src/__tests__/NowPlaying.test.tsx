import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { NowPlaying } from '../components/NowPlaying';
import { PlayerStatus } from '../types';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    playPause: vi.fn(),
    previous: vi.fn(),
    next: vi.fn(),
    setVolume: vi.fn(),
    seek: vi.fn(),
    setShuffle: vi.fn(),
    setRepeat: vi.fn(),
    setFavorite: vi.fn(),
    setRating: vi.fn(),
    startTrackRadio: vi.fn(),
  },
  getApiUrl: (url: string) => url,
}));

const mockStatus: PlayerStatus = {
  state: 'Playing',
  current_track: {
    id: 'song-1',
    index: 0,
    title: 'Comfortably Numb',
    artist: 'Pink Floyd',
    album: 'The Wall',
    length: 382,
    pretty_length: '6:22',
    is_local: true,
    user_favorite: false,
    user_rating: 3,
  },
  position: 120,
  duration: 382,
  volume: 70,
  repeat_mode: 0,
  repeat_label: 'none',
  shuffle_mode: 0,
  shuffle: false,
  feishin_connected: true,
  feishin_version: '1.17.0',
};

describe('NowPlaying Component (Feishin)', () => {
  it('renders track metadata, favorite, stars, and playback state', () => {
    render(<NowPlaying status={mockStatus} />);
    expect(screen.getByText('Comfortably Numb')).toBeInTheDocument();
    expect(screen.getByText('Pink Floyd')).toBeInTheDocument();
    expect(screen.getByText('The Wall')).toBeInTheDocument();
    expect(screen.getByText('2:00')).toBeInTheDocument();
    expect(screen.getByText('6:22')).toBeInTheDocument();
    expect(screen.getByLabelText('Favori')).toBeInTheDocument();
    expect(screen.getByLabelText('5 yıldız ver')).toBeInTheDocument();
  });

  it('triggers play/pause, favorite, rating, and volume controls', () => {
    render(<NowPlaying status={mockStatus} />);
    fireEvent.click(screen.getByTitle('Duraklat'));
    expect(api.playPause).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Favori'));
    expect(api.setFavorite).toHaveBeenCalledWith(true, 'song-1');

    fireEvent.click(screen.getByLabelText('5 yıldız ver'));
    expect(api.setRating).toHaveBeenCalledWith(5, 'song-1');

    fireEvent.click(screen.getByLabelText('Sesi artır'));
    expect(api.setVolume).toHaveBeenCalledWith(75);

    fireEvent.click(screen.getByText('88% HK AUX'));
    expect(api.setVolume).toHaveBeenCalledWith(88);
  });
});
