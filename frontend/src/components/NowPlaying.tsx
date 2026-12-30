import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Volume2,
  VolumeX,
  Volume1,
  Music,
  Plus,
  Minus,
  Mic2,
  Moon,
  Heart,
  Star,
  Radio,
} from 'lucide-react';
import { PlayerStatus, SleepTimerStatus } from '../types';
import { api, getApiUrl } from '../api';
import { AudiophileBadge } from './AudiophileBadge';
import { LyricsModal } from './LyricsModal';
import { SleepTimerModal } from './SleepTimerModal';

interface NowPlayingProps {
  status: PlayerStatus | null;
  sleepTimer?: SleepTimerStatus | null;
  onTimerUpdate?: (status: SleepTimerStatus) => void;
}

export const NowPlaying: React.FC<NowPlayingProps> = React.memo(({ status, sleepTimer, onTimerUpdate }) => {
  const [seeking, setSeeking] = useState(false);
  const [seekVal, setSeekVal] = useState(0);
  const [isLyricsOpen, setIsLyricsOpen] = useState(false);
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [radioBusy, setRadioBusy] = useState(false);
  const lastUnmutedVolume = useRef<number>(75);
  const seekLockTimer = useRef<number | null>(null);

  const currentTrack = status?.current_track;
  const isPlaying = status?.state === 'Playing';
  const duration = status?.duration || currentTrack?.length || 0;
  const currentPos = seeking ? seekVal : (status?.position || 0);
  const isFav = Boolean(currentTrack?.user_favorite);
  const userRating = currentTrack?.user_rating || 0;

  useEffect(() => {
    if (status?.volume && status.volume > 0) {
      lastUnmutedVolume.current = status.volume;
    }
  }, [status?.volume]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSeekCommit = async () => {
    await api.seek(seekVal);
    if (seekLockTimer.current) clearTimeout(seekLockTimer.current);
    seekLockTimer.current = window.setTimeout(() => setSeeking(false), 600);
  };

  const handleVolumeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await api.setVolume(parseInt(e.target.value, 10));
  };

  const handleVolumeStep = async (step: number) => {
    const cur = status?.volume ?? 50;
    await api.setVolume(Math.max(0, Math.min(100, cur + step)));
  };

  const toggleMute = async () => {
    const currentVol = status?.volume || 0;
    if (currentVol > 0) {
      lastUnmutedVolume.current = currentVol;
      await api.setVolume(0);
    } else {
      await api.setVolume(lastUnmutedVolume.current || 75);
    }
  };

  const toggleFavorite = async () => {
    if (!currentTrack?.id) return;
    await api.setFavorite(!isFav, currentTrack.id);
  };

  const handleRate = async (stars: number) => {
    if (!currentTrack?.id) return;
    const nextRating = userRating === stars ? 0 : stars;
    await api.setRating(nextRating, currentTrack.id);
  };

  const handleTrackRadio = async () => {
    if (!currentTrack?.id || radioBusy) return;
    setRadioBusy(true);
    try {
      await api.startTrackRadio(currentTrack.id, 'now');
    } catch (e) {
      console.error('Track radio failed', e);
    } finally {
      setTimeout(() => setRadioBusy(false), 800);
    }
  };

  const artUrl = currentTrack
    ? getApiUrl(`/api/artwork/current?id=${encodeURIComponent(currentTrack.id || currentTrack.title)}`)
    : '/icons/icon-512.png';

  return (
    <div className="w-full max-w-md landscape:max-w-4xl mx-auto h-full flex flex-col landscape:flex-row items-center justify-between landscape:justify-center landscape:items-center px-4 py-2 select-none landscape:gap-8 flex-1">
      {/* Album Artwork Frame with Ambient Glow */}
      <div className="relative flex-1 min-h-0 landscape:flex-initial landscape:h-full w-full flex items-center justify-center my-1 landscape:my-0">
        <div className="relative w-auto h-full max-h-[34vh] max-w-[74vw] landscape:max-h-[72vh] landscape:max-w-none aspect-square flex items-center justify-center">
          {currentTrack && (
            <div aria-hidden="true" className="absolute -inset-6 pointer-events-none">
              <img
                src={artUrl}
                alt=""
                className="w-full h-full object-cover rounded-3xl blur-3xl opacity-75 transform scale-130 saturate-[2.2]"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            </div>
          )}
          <div className="relative w-full h-full rounded-2xl overflow-hidden bg-hifi-800 shadow-2xl border border-white/10 flex items-center justify-center">
            {currentTrack ? (
              <img
                src={artUrl}
                alt={currentTrack.album || 'Kapak'}
                className="w-full h-full object-cover"
                onError={(e) => { (e.target as HTMLImageElement).src = '/icons/icon-512.png'; }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-neutral-500">
                <Music className="w-14 h-14 stroke-1 mb-2" />
                <span className="text-[11px] uppercase tracking-wider">Parça Çalmıyor</span>
              </div>
            )}
            {status?.radio_active && (
              <div className="absolute top-2.5 left-2.5 inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-rose-600/90 text-white text-[10px] font-bold shadow">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>CANLI RADYO</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Controls Container */}
      <div className="w-full landscape:flex-1 landscape:max-w-md flex flex-col justify-end landscape:justify-center flex-shrink-0 landscape:space-y-1">
        {/* Track Info */}
        <div className="w-full text-center landscape:text-left mt-2 landscape:mt-0 mb-1 px-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg sm:text-xl landscape:text-base font-bold tracking-tight text-white truncate">
                {currentTrack?.title || 'Oynatmaya Hazır'}
              </h2>
              <p className="text-sm landscape:text-xs font-medium text-amber-500/90 truncate mt-0.5">
                {currentTrack?.artist || 'Feishin Player'}
              </p>
              <p className="text-xs landscape:text-[11px] text-neutral-400 truncate mt-0.5">
                {currentTrack?.album || (status?.radio_active ? 'Canlı Radyo Akışı' : 'Beklemede')}
              </p>
            </div>
            {currentTrack?.id && (
              <button
                onClick={toggleFavorite}
                className={`p-2 rounded-full border transition active:scale-90 flex-shrink-0 ${
                  isFav
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                    : 'bg-white/5 border-white/10 text-neutral-400 hover:text-rose-300'
                }`}
                title={isFav ? 'Favoriden çıkar' : 'Favoriye ekle'}
                aria-label="Favori"
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-400' : ''}`} />
              </button>
            )}
          </div>

          {/* Star Rating (Feishin native!) */}
          {currentTrack?.id && !status?.radio_active && (
            <div className="flex items-center justify-center landscape:justify-start space-x-1 mt-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => handleRate(n)}
                  className="p-0.5 transition active:scale-90"
                  title={`${n} yıldız`}
                  aria-label={`${n} yıldız ver`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      n <= userRating ? 'text-amber-400 fill-amber-400' : 'text-neutral-600 hover:text-amber-300'
                    }`}
                  />
                </button>
              ))}
            </div>
          )}

          {/* Action Pills & Audiophile Badge */}
          <div className="flex flex-wrap items-center justify-center landscape:justify-start gap-2 mt-2">
            <AudiophileBadge track={currentTrack} />
            {currentTrack && (
              <button
                onClick={() => setIsLyricsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-neutral-200 hover:text-amber-300 bg-white/5 hover:bg-amber-500/15 border border-white/10 transition active:scale-95 flex-shrink-0"
                title="Şarkı Sözleri"
              >
                <Mic2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Sözler</span>
              </button>
            )}
            {currentTrack?.id && !status?.radio_active && (
              <button
                onClick={handleTrackRadio}
                disabled={radioBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-neutral-200 hover:text-cyan-300 bg-white/5 hover:bg-cyan-500/15 border border-white/10 transition active:scale-95 flex-shrink-0 disabled:opacity-50"
                title="Bu şarkıdan benzer radyo başlat"
              >
                <Radio className="w-3.5 h-3.5 text-cyan-400" />
                <span>Benzer</span>
              </button>
            )}
            <button
              onClick={() => setIsSleepModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition active:scale-95 flex-shrink-0 ${
                sleepTimer?.active
                  ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-500/40 animate-pulse'
                  : 'text-neutral-200 hover:text-indigo-300 bg-white/5 hover:bg-indigo-500/15 border border-white/10'
              }`}
              title="Uyku Zamanlayıcısı"
            >
              <Moon className="w-3.5 h-3.5 text-indigo-400" />
              <span>
                {sleepTimer?.active
                  ? `${Math.floor(sleepTimer.remaining_seconds / 60)}:${(sleepTimer.remaining_seconds % 60).toString().padStart(2, '0')}`
                  : 'Uyku'}
              </span>
            </button>
          </div>
        </div>

        {/* Scrubber */}
        <div className="w-full my-1.5 landscape:my-1 px-1">
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={Math.min(currentPos, duration || 100)}
            onPointerDown={() => setSeeking(true)}
            onChange={(e) => {
              setSeeking(true);
              setSeekVal(parseFloat(e.target.value));
            }}
            onPointerUp={handleSeekCommit}
            className="w-full"
            aria-label="İlerleme çubuğu"
          />
          <div className="flex justify-between text-[11px] landscape:text-[10px] font-mono text-neutral-400 mt-1">
            <span>{formatTime(currentPos)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="w-full flex items-center justify-between px-1 my-2 landscape:my-1">
          <button
            onClick={() => api.setShuffle()}
            className={`p-2 rounded-full transition ${
              status?.shuffle || (status?.shuffle_mode || 0) > 0
                ? 'text-amber-500 bg-amber-500/10'
                : 'text-neutral-400 hover:text-white'
            }`}
            title="Karışık"
            aria-label="Karışık çal"
          >
            <Shuffle className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            onClick={() => api.previous()}
            className="p-2.5 sm:p-3 rounded-full text-neutral-200 hover:text-white hover:bg-white/5 active:scale-95 transition"
            title="Önceki"
            aria-label="Önceki parça"
          >
            <SkipBack className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
          </button>

          <button
            onClick={() => api.playPause()}
            className="w-14 h-14 sm:w-16 sm:h-16 landscape:w-11 landscape:h-11 rounded-full bg-gradient-to-tr from-amber-500 to-orange-500 text-black flex items-center justify-center shadow-lg shadow-amber-500/25 active:scale-95 hover:scale-105 transition"
            title={isPlaying ? 'Duraklat' : 'Çal'}
            aria-label={isPlaying ? 'Duraklat' : 'Çal'}
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 landscape:w-5 landscape:h-5 fill-black stroke-black" />
            ) : (
              <Play className="w-6 h-6 landscape:w-5 landscape:h-5 fill-black stroke-black ml-0.5" />
            )}
          </button>

          <button
            onClick={() => api.next()}
            className="p-2.5 sm:p-3 rounded-full text-neutral-200 hover:text-white hover:bg-white/5 active:scale-95 transition"
            title="Sonraki"
            aria-label="Sonraki parça"
          >
            <SkipForward className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
          </button>

          <button
            onClick={() => api.setRepeat()}
            className={`p-2 rounded-full transition relative ${
              (status?.repeat_mode || 0) > 0
                ? 'text-amber-500 bg-amber-500/10'
                : 'text-neutral-400 hover:text-white'
            }`}
            title={`Tekrar: ${status?.repeat_label || 'none'}`}
            aria-label="Tekrar modu"
          >
            <Repeat className="w-4 h-4 sm:w-5 sm:h-5" />
            {status?.repeat_mode === 1 && (
              <span className="absolute text-[8px] font-bold bottom-1 right-1">1</span>
            )}
          </button>
        </div>

        {/* Volume */}
        <div className="w-full px-1.5 mt-0.5 mb-5 landscape:mb-0">
          <div className="w-full flex items-center space-x-1.5 sm:space-x-2 py-0.5">
            <button
              onClick={toggleMute}
              className="p-1 rounded-md text-neutral-400 hover:text-amber-400 transition active:scale-95 flex-shrink-0"
              aria-label="Sesi kapat/aç"
            >
              {(status?.volume || 0) === 0 ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (status?.volume || 0) < 50 ? (
                <Volume1 className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={() => handleVolumeStep(-5)}
              className="p-1 rounded text-neutral-500 hover:text-neutral-300 active:scale-90 transition flex-shrink-0"
              aria-label="Sesi azalt"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={status?.volume || 0}
              onChange={handleVolumeChange}
              className="flex-1 volume-slider"
              aria-label="Ses düzeyi"
            />
            <button
              onClick={() => handleVolumeStep(5)}
              className="p-1 rounded text-neutral-500 hover:text-neutral-300 active:scale-90 transition flex-shrink-0"
              aria-label="Sesi artır"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-neutral-400 w-7 text-right flex-shrink-0">
              {status?.volume || 0}%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 px-1 mt-3">
            {[
              { v: 20, label: '20% Gece', activeCls: 'bg-indigo-500/30 text-indigo-200 border-indigo-500/50' },
              { v: 50, label: '50% Günlük', activeCls: 'bg-amber-500/30 text-amber-200 border-amber-500/50' },
              { v: 88, label: '88% HK AUX', activeCls: 'bg-amber-500/30 text-amber-200 border-amber-500/50 font-bold' },
            ].map((p) => (
              <button
                key={p.v}
                onClick={() => api.setVolume(p.v)}
                className={`py-1 px-2 rounded-xl text-xs font-mono text-center transition border ${
                  status?.volume === p.v
                    ? p.activeCls
                    : 'bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-neutral-200 border-white/5'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <LyricsModal
        isOpen={isLyricsOpen}
        onClose={() => setIsLyricsOpen(false)}
        currentTrack={currentTrack}
        currentPosition={currentPos}
        isPlaying={isPlaying}
        onSeek={async (pos) => { await api.seek(Math.floor(pos)); }}
      />

      <SleepTimerModal
        isOpen={isSleepModalOpen}
        onClose={() => setIsSleepModalOpen(false)}
        timerStatus={sleepTimer}
        onTimerUpdate={(st) => onTimerUpdate?.(st)}
      />
    </div>
  );
});
