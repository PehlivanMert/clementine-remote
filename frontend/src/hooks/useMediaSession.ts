import { useEffect, useRef } from 'react';
import { PlayerStatus } from '../types';
import { api, getApiUrl } from '../api';

export function useMediaSession(status: PlayerStatus | null) {
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    if (!silentAudioRef.current) {
      const audio = new Audio('/silence.mp3');
      audio.loop = true;
      audio.preload = 'auto';
      audio.setAttribute('playsinline', 'true');
      audio.setAttribute('webkit-playsinline', 'true');
      audio.setAttribute('x-webkit-airplay', 'allow');
      audio.volume = 0.01;
      silentAudioRef.current = audio;
    }

    const audio = silentAudioRef.current;
    const handleInteraction = () => {
      if (audio && status?.state === 'Playing' && audio.paused) {
        try {
          const p = audio.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      }
    };

    window.addEventListener('click', handleInteraction, { passive: true });
    window.addEventListener('touchstart', handleInteraction, { passive: true });
    window.addEventListener('pointerdown', handleInteraction, { passive: true });

    return () => {
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('touchstart', handleInteraction);
      window.removeEventListener('pointerdown', handleInteraction);
    };
  }, [status?.state]);

  useEffect(() => {
    const audio = silentAudioRef.current;
    if (!audio) return;
    if (status?.state === 'Playing') {
      try {
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    } else {
      try { audio.pause(); } catch {}
    }
  }, [status?.state]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const actionHandlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', async () => { await api.play(); }],
      ['pause', async () => { await api.pause(); }],
      ['previoustrack', async () => api.previous()],
      ['nexttrack', async () => api.next()],
      [
        'seekto',
        async (details) => {
          if (details.seekTime !== undefined && details.seekTime !== null) {
            await api.seek(Math.floor(details.seekTime));
          }
        },
      ],
    ];

    actionHandlers.forEach(([action, handler]) => {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch {}
    });

    return () => {
      actionHandlers.forEach(([action]) => {
        try { navigator.mediaSession.setActionHandler(action, null); } catch {}
      });
    };
  }, []);

  const currentTrack = status?.current_track;
  const trackId = currentTrack?.id || '';
  const trackTitle = currentTrack?.title || '';
  const trackArtist = currentTrack?.artist || '';
  const trackAlbum = currentTrack?.album || '';

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    if (trackTitle || trackArtist) {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const rawArt = getApiUrl(`/api/artwork/current?id=${encodeURIComponent(trackId || trackTitle)}`);
      const artworkUrl = rawArt.startsWith('http') ? rawArt : `${origin}${rawArt}`;
      const metadataObj = {
        title: trackTitle || 'Feishin Player',
        artist: trackArtist || 'Feishin',
        album: trackAlbum || '',
        artwork: [
          { src: artworkUrl, sizes: '96x96', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '128x128', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '256x256', type: 'image/jpeg' },
          { src: artworkUrl, sizes: '512x512', type: 'image/jpeg' },
        ],
      };
      try {
        navigator.mediaSession.metadata =
          typeof window.MediaMetadata !== 'undefined'
            ? new window.MediaMetadata(metadataObj)
            : (metadataObj as any);
      } catch {
        navigator.mediaSession.metadata = metadataObj as any;
      }
    } else {
      navigator.mediaSession.metadata = null;
    }
  }, [trackId, trackTitle, trackArtist, trackAlbum]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState =
      status?.state === 'Playing' ? 'playing' : status?.state === 'Paused' ? 'paused' : 'none';
  }, [status?.state]);

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    const isPlaying = status?.state === 'Playing';
    if (status?.duration && status.duration > 0 && typeof status?.position === 'number' && status.position >= 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: status.duration,
          playbackRate: isPlaying ? 1.0 : 0.0,
          position: Math.min(Math.max(0, status.position), status.duration),
        });
      } catch {}
    }
  }, [status?.position, status?.duration, status?.state]);
}
