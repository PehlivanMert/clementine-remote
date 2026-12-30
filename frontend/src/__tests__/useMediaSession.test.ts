import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useMediaSession } from '../hooks/useMediaSession';
import { PlayerStatus } from '../types';

vi.mock('../api', () => ({
  api: {
    play: vi.fn(),
    pause: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    seek: vi.fn(),
  },
  getApiUrl: (url: string) => url,
}));

describe('useMediaSession Hook (Feishin)', () => {
  let mockMediaSession: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockMediaSession = {
      metadata: null,
      playbackState: 'none',
      setActionHandler: vi.fn(),
      setPositionState: vi.fn(),
    };
    Object.defineProperty(navigator, 'mediaSession', {
      value: mockMediaSession,
      writable: true,
      configurable: true,
    });
  });

  it('updates metadata and keeps reference stable on position tick', () => {
    const s1: PlayerStatus = {
      state: 'Playing',
      current_track: { id: 't1', index: 0, title: 'Time', artist: 'Pink Floyd', album: 'DSOTM', length: 425, pretty_length: '7:05', is_local: true },
      position: 10,
      duration: 425,
      volume: 80,
      repeat_mode: 0,
      shuffle_mode: 0,
      feishin_connected: true,
      feishin_version: '1.17.0',
    };
    const { rerender } = renderHook(({ status }) => useMediaSession(status), { initialProps: { status: s1 } });
    const metaRef = mockMediaSession.metadata;
    expect(metaRef.title).toBe('Time');

    rerender({ status: { ...s1, position: 11 } });
    expect(mockMediaSession.metadata).toBe(metaRef);
    expect(mockMediaSession.setPositionState).toHaveBeenCalledWith({ duration: 425, playbackRate: 1.0, position: 11 });
  });
});
