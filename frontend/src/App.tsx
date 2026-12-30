import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { TabBar, TabType } from './components/TabBar';
import { NowPlaying } from './components/NowPlaying';
import { OfflineView } from './components/OfflineView';
import { PlaylistView } from './components/PlaylistView';
import { LibraryView } from './components/LibraryView';
import { SearchView } from './components/SearchView';
import { SystemView } from './components/SystemView';
import { LoginModal } from './components/LoginModal';
import { PlayerStatus, QueueState, SleepTimerStatus } from './types';
import { useWebSocket } from './hooks/useWebSocket';
import { useMediaSession } from './hooks/useMediaSession';
import { api, getStoredToken } from './api';

export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(getStoredToken()));
  const [isServerOnline, setIsServerOnline] = useState<boolean>(false);
  const [currentTab, setCurrentTab] = useState<TabType>('player');
  const [status, setStatus] = useState<PlayerStatus | null>(null);
  const [queue, setQueue] = useState<QueueState>({ current_unique_id: null, items: [] });
  const [sleepTimer, setSleepTimer] = useState<SleepTimerStatus | null>(null);

  useMediaSession(status);

  const fetchInitialState = useCallback(async () => {
    try {
      const [s, q] = await Promise.all([api.getStatus(), api.getQueue()]);
      setStatus(s);
      setQueue(q);
      api.getSleepTimer().then(setSleepTimer).catch(() => {});
    } catch (e) {
      console.error('Initial state fetch error:', e);
    }
  }, []);

  const checkConnectivity = useCallback(async () => {
    try {
      const sys = await api.getSystemInfo();
      setIsServerOnline(true);
      const auth = await api.checkAuth();
      setIsAuthenticated(auth.authenticated);
      if (auth.authenticated) {
        await fetchInitialState();
      }
      if (auth.authenticated && sys.feishin_connected === false) {
        setStatus((prev) => (prev ? { ...prev, feishin_connected: false, state: 'Idle' } : null));
      }
    } catch {
      setIsServerOnline(false);
    }
  }, [fetchInitialState]);

  useEffect(() => {
    checkConnectivity();
    const handleAuthReq = () => setIsAuthenticated(false);
    window.addEventListener('auth_required', handleAuthReq);
    return () => window.removeEventListener('auth_required', handleAuthReq);
  }, [checkConnectivity]);

  useEffect(() => {
    if (status?.current_track?.title) {
      try {
        localStorage.setItem(
          'feishin_last_track',
          JSON.stringify({ track: status.current_track, savedAt: Date.now() })
        );
      } catch {}
    }
  }, [status?.current_track]);

  const handleWsEvent = useCallback((event: string, data: any) => {
    switch (event) {
      case 'initial_state':
        if (data?.status) setStatus(data.status);
        if (data?.queue) setQueue(data.queue);
        break;
      case 'status_updated':
        if (data) setStatus(data);
        break;
      case 'state_changed':
        setStatus((prev) => (prev ? { ...prev, state: data } : prev));
        break;
      case 'track_changed':
        setStatus((prev) =>
          prev ? { ...prev, current_track: data, duration: data?.length || 0, position: 0 } : prev
        );
        break;
      case 'position_changed':
        setStatus((prev) => (prev ? { ...prev, position: data } : prev));
        break;
      case 'volume_changed':
        setStatus((prev) => (prev ? { ...prev, volume: data } : prev));
        break;
      case 'repeat_changed':
        setStatus((prev) =>
          prev ? { ...prev, repeat_mode: data.mode, repeat_label: data.label } : prev
        );
        break;
      case 'shuffle_changed':
        setStatus((prev) =>
          prev ? { ...prev, shuffle_mode: data.mode, shuffle: data.shuffle } : prev
        );
        break;
      case 'favorite_changed':
        setStatus((prev) => {
          if (!prev?.current_track || prev.current_track.id !== data?.id) return prev;
          return { ...prev, current_track: { ...prev.current_track, user_favorite: data.favorite } };
        });
        break;
      case 'rating_changed':
        setStatus((prev) => {
          if (!prev?.current_track || prev.current_track.id !== data?.id) return prev;
          return { ...prev, current_track: { ...prev.current_track, user_rating: data.rating } };
        });
        break;
      case 'queue_updated':
        if (data) setQueue(data);
        break;
      case 'radio_status_changed':
        setStatus((prev) => (prev ? { ...prev, radio_active: Boolean(data?.isActive) } : prev));
        break;
      case 'accent_color_changed':
        setStatus((prev) => (prev ? { ...prev, accent_color: data } : prev));
        break;
      case 'feishin_connection_changed':
        setStatus((prev) => (prev ? { ...prev, feishin_connected: Boolean(data) } : prev));
        break;
      case 'sleep_timer_updated':
        setSleepTimer(data);
        break;
      default:
        break;
    }
  }, []);

  const { isConnected: wsConnected, reconnect: reconnectWs } = useWebSocket(handleWsEvent, isAuthenticated);

  // Smooth auto-recovery polling when Feishin or WS is offline
  useEffect(() => {
    if (wsConnected && status?.feishin_connected) return;
    const interval = setInterval(() => {
      checkConnectivity();
      if (!wsConnected && isAuthenticated) reconnectWs();
    }, 3500);
    return () => clearInterval(interval);
  }, [wsConnected, status?.feishin_connected, isAuthenticated, checkConnectivity, reconnectWs]);

  return (
    <div className="h-screen h-[100dvh] bg-hifi-900 text-slate-100 flex flex-col font-sans overflow-hidden">
      <Navbar status={status} wsConnected={wsConnected} onOpenSystem={() => setCurrentTab('system')} />

      <main className="flex-1 main-content-layout safe-x flex flex-col min-h-0 overflow-y-auto">
        {currentTab === 'player' && (
          (!isServerOnline || !status?.feishin_connected) ? (
            <OfflineView
              wsConnected={wsConnected}
              status={status}
              onRetry={() => {
                checkConnectivity();
                reconnectWs();
              }}
              onBrowseLibrary={() => setCurrentTab('queue')}
            />
          ) : (
            <NowPlaying status={status} sleepTimer={sleepTimer} onTimerUpdate={setSleepTimer} />
          )
        )}
        {currentTab === 'queue' && (
          <PlaylistView
            queue={queue}
            status={status}
            onRefresh={async () => {
              try {
                setQueue(await api.getQueue());
              } catch {}
            }}
          />
        )}
        {currentTab === 'library' && <LibraryView />}
        {currentTab === 'search' && <SearchView />}
        {currentTab === 'system' && (
          <SystemView
            onLogout={async () => {
              await api.logout();
              setIsAuthenticated(false);
            }}
          />
        )}
      </main>

      <TabBar currentTab={currentTab} onTabChange={setCurrentTab} queueCount={queue.items.length} />

      {!isAuthenticated && isServerOnline && (
        <LoginModal
          onSuccess={() => {
            setIsAuthenticated(true);
            fetchInitialState();
            reconnectWs();
          }}
        />
      )}
    </div>
  );
};

export default App;
