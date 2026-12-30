import React, { useState, useEffect } from 'react';
import { Search, X, Plus, Play, Disc, Music, Radio, ListMusic, Shuffle, Check } from 'lucide-react';
import { SearchResults, TrackMetadata, PlayType } from '../types';
import { api, getApiUrl } from '../api';

export const SearchView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await api.search(query.trim(), 25));
      } catch (e) {
        console.error('Search error:', e);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const handlePlayTrack = async (trk: TrackMetadata, playType: PlayType) => {
    if (!trk.id) return;
    await api.playTrack(trk.id, playType);
    flash(`"${trk.title}" (${playType})`);
  };

  return (
    <div className="max-w-md landscape:max-w-3xl mx-auto px-4 py-4 w-full pb-20">
      {feedback && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center space-x-2">
          <Check className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="truncate">{feedback}</span>
        </div>
      )}

      <div className="relative mb-5">
        <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Feishin'de parça, albüm, liste veya radyo ara..."
          className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-9 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition"
          autoFocus
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-16 text-xs text-neutral-400">Feishin aranıyor...</div>
      ) : results ? (
        <div className="space-y-6">
          {results.tracks.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-2">Parçalar</h3>
              <div className="space-y-1.5">
                {results.tracks.map((trk) => (
                  <div
                    key={trk.id}
                    onClick={() => handlePlayTrack(trk, 'now')}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.06] cursor-pointer transition gap-2"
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
                        onClick={(e) => { e.stopPropagation(); handlePlayTrack(trk, 'next'); }}
                        className="px-1.5 py-1 rounded bg-white/5 hover:bg-white/15 text-[10px] text-neutral-300"
                        title="Sonraki"
                      >
                        Sonraki
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handlePlayTrack(trk, 'last'); }}
                        className="p-1.5 rounded-lg hover:bg-amber-500/20 text-neutral-400 hover:text-amber-300"
                        title="Sıra sonuna ekle"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {results.albums.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-2">Albümler</h3>
              <div className="grid grid-cols-2 gap-2">
                {results.albums.map((alb) => (
                  <div
                    key={alb.id}
                    onClick={async () => { await api.playAlbum(alb.id, 'now'); flash(`Albüm: ${alb.name}`); }}
                    className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-amber-500/30 cursor-pointer flex items-center space-x-2.5"
                  >
                    <div className="w-10 h-10 rounded-lg bg-hifi-800 border border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {alb.art_url ? (
                        <img src={getApiUrl(alb.art_url)} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Disc className="w-5 h-5 text-neutral-500" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">{alb.name}</p>
                      <p className="text-[10px] text-neutral-400 truncate">{alb.artist}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {results.playlists.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-2">Çalma Listeleri</h3>
              <div className="space-y-1.5">
                {results.playlists.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] border border-white/5 gap-2"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <ListMusic className="w-4 h-4 text-amber-400 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{pl.name}</p>
                        <p className="text-[10px] text-neutral-400">{pl.song_count} parça</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1">
                      <button
                        onClick={async () => { await api.playPlaylist(pl.id, 'now'); flash(`Liste: ${pl.name}`); }}
                        className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                      <button
                        onClick={async () => { await api.playPlaylist(pl.id, 'shuffle'); flash(`Karışık: ${pl.name}`); }}
                        className="p-1.5 rounded-lg bg-white/5 text-neutral-300"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {results.radios.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-2">Radyo</h3>
              <div className="space-y-1.5">
                {results.radios.map((r) => (
                  <div
                    key={r.id}
                    onClick={async () => { await api.playRadio(r.id); flash(`Radyo: ${r.name}`); }}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-cyan-500/40 cursor-pointer"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <Radio className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                      <span className="text-xs font-semibold text-white truncate">{r.name}</span>
                    </div>
                    <Play className="w-3.5 h-3.5 text-cyan-400 fill-cyan-400" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {!results.tracks.length && !results.albums.length && !results.playlists.length && !results.radios.length && (
            <div className="text-center py-16 text-xs text-neutral-500">"{query}" için sonuç bulunamadı.</div>
          )}
        </div>
      ) : (
        <div className="text-center py-20 text-neutral-500 text-xs">
          Canlı Feishin & Navidrome arşivinde aramak için yukarıya yazın
        </div>
      )}
    </div>
  );
};
