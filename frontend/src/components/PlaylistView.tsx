import React, { useState } from 'react';
import { Play, Trash2, Disc, AlertTriangle, ArrowUp, ArrowDown, RefreshCw, Radio } from 'lucide-react';
import { QueueState, PlayerStatus } from '../types';
import { api, getApiUrl } from '../api';

interface PlaylistViewProps {
  queue: QueueState;
  status: PlayerStatus | null;
  onRefresh?: () => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = React.memo(({ queue, status, onRefresh }) => {
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const items = queue?.items || [];
  const currentUid = queue?.current_unique_id;
  const isPlaying = status?.state === 'Playing';

  const handleJump = async (uniqueId: string) => {
    await api.queueJump(uniqueId);
  };

  const handleRemove = async (e: React.MouseEvent, uniqueId: string) => {
    e.stopPropagation();
    await api.queueRemove(uniqueId);
  };

  const handleMove = async (e: React.MouseEvent, index: number, dir: -1 | 1) => {
    e.stopPropagation();
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const item = items[index];
    const target = items[targetIdx];
    await api.queueReorder(item.unique_id, target.unique_id, dir === -1 ? 'top' : 'bottom');
  };

  const handleClear = async () => {
    setIsClearing(true);
    try {
      await api.queueClear();
      setShowClearConfirm(false);
    } catch (e) {
      console.error('Failed to clear queue', e);
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="max-w-md landscape:max-w-4xl mx-auto px-4 py-3 w-full">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/5 gap-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center space-x-2">
            <span>Çalma Sırası</span>
            {status?.radio_active && (
              <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
                <Radio className="w-2.5 h-2.5 animate-pulse" />
                <span>Radyo</span>
              </span>
            )}
          </h2>
          <p className="text-xs text-neutral-400">{items.length} parça sırada</p>
        </div>

        <div className="flex items-center space-x-1.5 flex-shrink-0">
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 active:scale-95 transition"
              title="Sırayı yenile"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          {items.length > 0 && (
            <button
              onClick={() => setShowClearConfirm(true)}
              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 active:scale-95 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Temizle</span>
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-neutral-500">
          <Disc className="w-12 h-12 stroke-1 mb-2 opacity-50" />
          <p className="text-sm font-medium">Çalma sırası boş</p>
          <p className="text-xs text-neutral-400 mt-1">Arşiv veya Ara sekmesinden müzik başlatın</p>
        </div>
      ) : (
        <div className="space-y-1.5 pb-20">
          {items.map((item, idx) => {
            const isCurrent = item.is_current || (currentUid ? item.unique_id === currentUid : false);
            return (
              <div
                key={item.unique_id}
                onClick={() => handleJump(item.unique_id)}
                className={`group flex items-center justify-between p-2 rounded-xl transition cursor-pointer border ${
                  isCurrent
                    ? 'bg-amber-500/10 border-amber-500/30 text-white'
                    : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.06] text-neutral-300'
                }`}
              >
                <div className="flex items-center space-x-3 min-w-0 flex-1">
                  <div className="relative w-10 h-10 rounded-lg bg-hifi-800 border border-white/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {item.art_url ? (
                      <img
                        src={getApiUrl(item.art_url)}
                        alt=""
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                      />
                    ) : (
                      <Disc className="w-5 h-5 text-neutral-600" />
                    )}
                    {isCurrent && isPlaying ? (
                      <div className="absolute inset-0 bg-black/55 flex items-end justify-center pb-2 space-x-0.5">
                        <span className="w-0.5 h-3 bg-amber-400 animate-pulse" />
                        <span className="w-0.5 h-2 bg-amber-400 animate-pulse delay-75" />
                        <span className="w-0.5 h-3.5 bg-amber-400 animate-pulse delay-150" />
                      </div>
                    ) : isCurrent ? (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                        <Play className="w-4 h-4 text-amber-400 fill-amber-400" />
                      </div>
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 pr-1">
                    <p className={`text-sm font-medium truncate ${isCurrent ? 'text-amber-400 font-semibold' : 'text-neutral-200'}`}>
                      {item.title}
                    </p>
                    <p className="text-xs text-neutral-400 truncate">
                      {item.artist}{item.album ? ` • ${item.album}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-1 flex-shrink-0">
                  <span className="hidden sm:inline text-[11px] font-mono text-neutral-500 mr-1">
                    {item.pretty_length}
                  </span>
                  <button
                    onClick={(e) => handleMove(e, idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/10 disabled:opacity-20"
                    title="Yukarı taşı"
                    aria-label="Yukarı taşı"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={(e) => handleMove(e, idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1.5 rounded-lg text-neutral-500 hover:text-white hover:bg-white/10 disabled:opacity-20"
                    title="Aşağı taşı"
                    aria-label="Aşağı taşı"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={(e) => handleRemove(e, item.unique_id)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10"
                    title="Sıradan çıkar"
                    aria-label="Sıradan çıkar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-hifi-800 border border-white/10 rounded-2xl p-5 max-w-sm w-full shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Sırayı Temizle?</h3>
              <p className="text-xs text-neutral-400 mt-1">
                Feishin çalma sırasındaki {items.length} parça kaldırılacak.
              </p>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 text-xs font-semibold"
                disabled={isClearing}
              >
                Vazgeç
              </button>
              <button
                onClick={handleClear}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
                disabled={isClearing}
              >
                {isClearing ? 'Temizleniyor...' : 'Temizle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
