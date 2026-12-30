import React, { useState, useEffect, useCallback } from 'react';
import { Disc, Play, Shuffle, ListPlus, Radio, Music, Plus, Check, X } from 'lucide-react';
import { PlaylistInfo, AlbumCard, TrackMetadata, RadioStation, PlayType } from '../types';
import { api, getApiUrl } from '../api';

type SubTab = 'playlists' | 'albums' | 'tracks' | 'radio';

export const LibraryView: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('playlists');
  const [playlists, setPlaylists] = useState<PlaylistInfo[]>([]);
  const [albums, setAlbums] = useState<AlbumCard[]>([]);
  const [tracks, setTracks] = useState<TrackMetadata[]>([]);
  const [radios, setRadios] = useState<RadioStation[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [addTargetSong, setAddTargetSong] = useState<TrackMetadata | null>(null);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const loadTab = useCallback(async (tab: SubTab, append = false) => {
    setLoading(true);
    try {
      if (tab === 'playlists') {
        const res = await api.getPlaylists(append ? playlists.length : 0, 100);
        setPlaylists((prev) => (append ? [...prev, ...res.items] : res.items));
        setHasMore(res.has_more);
      } else if (tab === 'albums') {
        const res = await api.getAlbums(append ? albums.length : 0, 60);
        setAlbums((prev) => (append ? [...prev, ...res.items] : res.items));
        setHasMore(res.has_more);
      } else if (tab === 'tracks') {
        const res = await api.getTracks(append ? tracks.length : 0, 60);
        setTracks((prev) => (append ? [...prev, ...res.items] : res.items));
        setHasMore(res.has_more);
      } else {
        const res = await api.getRadios(0, 50);
        setRadios(res.items);
        setHasMore(res.has_more);
      }
    } catch (e) {
      console.error('Library load failed', e);
      flash('Feishin bağlı değil veya veri alınamadı');
    } finally {
      setLoading(false);
    }
  }, [playlists.length, albums.length, tracks.length]);

  useEffect(() => {
    loadTab(subTab, false);
  }, [subTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const playPl = async (pl: PlaylistInfo, playType: PlayType) => {
    await api.playPlaylist(pl.id, playType);
    flash(`"${pl.name}" (${playType})`);
  };

  const playAlb = async (alb: AlbumCard, playType: PlayType) => {
    await api.playAlbum(alb.id, playType);
    flash(`"${alb.name}" (${playType})`);
  };

  const playTrk = async (trk: TrackMetadata, playType: PlayType) => {
    if (!trk.id) return;
    await api.playTrack(trk.id, playType);
    flash(`"${trk.title}" (${playType})`);
  };

  const openAddModal = async (e: React.MouseEvent, trk: TrackMetadata) => {
    e.stopPropagation();
    if (!playlists.length) {
      const res = await api.getPlaylists(0, 100);
      setPlaylists(res.items);
    }
    setAddTargetSong(trk);
  };

  const confirmAddToPlaylist = async (pl: PlaylistInfo) => {
    if (!addTargetSong?.id) return;
    await api.addToPlaylist(pl.id, addTargetSong.id);
    flash(`"${addTargetSong.title}" → "${pl.name}"`);
    setAddTargetSong(null);
  };

  return (
    <div className="max-w-md landscape:max-w-4xl mx-auto px-4 py-4 w-full pb-20">
      {feedback && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center space-x-2">
          <Check className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="truncate">{feedback}</span>
        </div>
      )}

      {/* Subtabs */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/5 p-1 mb-4 border border-white/5">
        {([
          { id: 'playlists', label: 'Listeler' },
          { id: 'albums', label: 'Albümler' },
          { id: 'tracks', label: 'Parçalar' },
          { id: 'radio', label: 'Radyo' },
        ] as { id: SubTab; label: string }[]).map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`py-1.5 text-xs font-semibold rounded-lg transition ${
              subTab === t.id
                ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && ((subTab === 'playlists' && !playlists.length) || (subTab === 'albums' && !albums.length) || (subTab === 'tracks' && !tracks.length) || (subTab === 'radio' && !radios.length)) ? (
        <div className="py-16 text-center text-xs text-neutral-400">Feishin üzerinden yükleniyor...</div>
      ) : subTab === 'playlists' ? (
        <div className="space-y-2">
          {playlists.map((pl) => (
            <div
              key={pl.id}
              className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/5 hover:border-amber-500/30 transition gap-2"
            >
              <div className="flex items-center space-x-3 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-lg bg-hifi-800 border border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                  {pl.art_url ? (
                    <img src={getApiUrl(pl.art_url)} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <Disc className="w-5 h-5 text-neutral-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{pl.name}</p>
                  <p className="text-[11px] text-neutral-400">{pl.song_count} parça • {pl.pretty_duration}</p>
                </div>
              </div>
              <div className="flex items-center space-x-1 flex-shrink-0">
                <button
                  onClick={() => playPl(pl, 'now')}
                  className="p-2 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-400 hover:text-black transition"
                  title="Çal"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  onClick={() => playPl(pl, 'shuffle')}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-300 transition"
                  title="Karışık Çal"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => playPl(pl, 'last')}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-300 transition"
                  title="Sıranın sonuna ekle"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : subTab === 'albums' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 landscape:grid-cols-4 gap-3">
          {albums.map((alb) => (
            <div
              key={alb.id}
              className="group p-2.5 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-amber-500/30 transition flex flex-col"
            >
              <div className="w-full aspect-square rounded-xl bg-hifi-800 border border-white/10 overflow-hidden mb-2 relative flex items-center justify-center">
                {alb.art_url ? (
                  <img src={getApiUrl(alb.art_url)} alt={alb.name} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <Disc className="w-10 h-10 text-neutral-600" />
                )}
              </div>
              <h3 className="text-xs font-semibold text-white truncate">{alb.name}</h3>
              <p className="text-[11px] text-amber-500/90 truncate">{alb.artist}</p>
              <p className="text-[10px] text-neutral-400 mt-0.5 mb-2">
                {alb.song_count} parça{alb.year ? ` • ${alb.year}` : ''}
              </p>
              <div className="flex items-center space-x-1 mt-auto">
                <button
                  onClick={() => playAlb(alb, 'now')}
                  className="flex-1 py-1.5 rounded-lg bg-amber-500 text-black text-[11px] font-bold flex items-center justify-center space-x-1"
                >
                  <Play className="w-3 h-3 fill-black" />
                  <span>Çal</span>
                </button>
                <button
                  onClick={() => playAlb(alb, 'shuffle')}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-300"
                  title="Karışık Çal"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => playAlb(alb, 'last')}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-300"
                  title="Sıraya ekle"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : subTab === 'tracks' ? (
        <div className="space-y-1.5">
          {tracks.map((trk) => (
            <div
              key={trk.id}
              onClick={() => playTrk(trk, 'now')}
              className="flex items-center justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.06] cursor-pointer transition gap-2"
            >
              <div className="flex items-center space-x-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg bg-hifi-800 border border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                  {trk.art_url ? (
                    <img src={getApiUrl(trk.art_url)} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <Music className="w-4 h-4 text-neutral-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{trk.title}</p>
                  <p className="text-xs text-neutral-400 truncate">{trk.artist}{trk.album ? ` • ${trk.album}` : ''}</p>
                </div>
              </div>
              <div className="flex items-center space-x-1 flex-shrink-0">
                <button
                  onClick={(e) => { e.stopPropagation(); playTrk(trk, 'next'); }}
                  className="px-1.5 py-1 rounded bg-white/5 hover:bg-white/15 text-[10px] text-neutral-300"
                  title="Sonraki çal"
                >
                  Sonraki
                </button>
                <button
                  onClick={(e) => openAddModal(e, trk)}
                  className="p-1.5 rounded-lg hover:bg-amber-500/20 text-neutral-400 hover:text-amber-300"
                  title="Listeye ekle"
                >
                  <ListPlus className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {radios.length === 0 ? (
            <div className="py-16 text-center text-xs text-neutral-500">Kayıtlı radyo istasyonu bulunamadı.</div>
          ) : (
            radios.map((r) => (
              <div
                key={r.id}
                onClick={async () => { await api.playRadio(r.id); flash(`Radyo başlatıldı: ${r.name}`); }}
                className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/5 hover:border-cyan-500/40 cursor-pointer transition"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center flex-shrink-0">
                    <Radio className="w-5 h-5 text-cyan-400" />
                  </div>
                  <span className="text-sm font-semibold text-white truncate">{r.name}</span>
                </div>
                <Play className="w-4 h-4 text-cyan-400 fill-cyan-400 flex-shrink-0" />
              </div>
            ))
          )}
        </div>
      )}

      {hasMore && subTab !== 'radio' && (
        <button
          onClick={() => loadTab(subTab, true)}
          disabled={loading}
          className="w-full mt-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 disabled:opacity-50"
        >
          {loading ? 'Yükleniyor...' : 'Daha Fazla Göster'}
        </button>
      )}

      {addTargetSong && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-hifi-850 border border-white/10 rounded-2xl p-4 max-w-sm w-full max-h-[75vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">Listeye Ekle</h3>
                <p className="text-[11px] text-amber-400 truncate">{addTargetSong.title}</p>
              </div>
              <button onClick={() => setAddTargetSong(null)} className="p-1 text-neutral-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-1.5">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  onClick={() => confirmAddToPlaylist(pl)}
                  className="w-full text-left px-3 py-2 rounded-xl bg-white/5 hover:bg-amber-500/20 text-xs text-neutral-200 hover:text-amber-300 border border-white/5 transition"
                >
                  {pl.name} <span className="text-neutral-500">({pl.song_count})</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
