import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PlaylistView } from '../components/PlaylistView';
import { QueueState, PlayerStatus } from '../types';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    queueJump: vi.fn(),
    queueRemove: vi.fn(),
    queueReorder: vi.fn(),
    queueClear: vi.fn().mockResolvedValue({ status: 'ok' }),
  },
  getApiUrl: (url: string) => url,
}));

const mockQueue: QueueState = {
  current_unique_id: 'u1',
  items: [
    { id: 's1', unique_id: 'u1', index: 0, title: 'Time', artist: 'Pink Floyd', album: 'DSOTM', length: 425, pretty_length: '7:05', has_art: false, is_current: true },
    { id: 's2', unique_id: 'u2', index: 1, title: 'Money', artist: 'Pink Floyd', album: 'DSOTM', length: 382, pretty_length: '6:22', has_art: false, is_current: false },
  ],
};

const mockStatus: PlayerStatus = {
  state: 'Playing',
  current_track: null,
  position: 50,
  duration: 425,
  volume: 80,
  repeat_mode: 0,
  shuffle_mode: 0,
  feishin_connected: true,
  feishin_version: '1.17.0',
};

describe('PlaylistView (Feishin Queue)', () => {
  it('renders queue items and triggers jump/remove/reorder/clear', async () => {
    render(<PlaylistView queue={mockQueue} status={mockStatus} />);
    expect(screen.getByText('2 parça sırada')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Money'));
    expect(api.queueJump).toHaveBeenCalledWith('u2');

    fireEvent.click(screen.getAllByLabelText('Sıradan çıkar')[0]);
    expect(api.queueRemove).toHaveBeenCalledWith('u1');

    fireEvent.click(screen.getAllByLabelText('Aşağı taşı')[0]);
    expect(api.queueReorder).toHaveBeenCalledWith('u1', 'u2', 'bottom');

    fireEvent.click(screen.getByText('Temizle'));
    fireEvent.click(screen.getAllByText('Temizle')[1]);
    await waitFor(() => expect(api.queueClear).toHaveBeenCalled());
  });
});
