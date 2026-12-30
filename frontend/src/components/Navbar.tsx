import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { PlayerStatus } from '../types';

interface NavbarProps {
  status: PlayerStatus | null;
  wsConnected: boolean;
  onOpenSystem: () => void;
}

export const Navbar: React.FC<NavbarProps> = React.memo(
  ({ status, wsConnected, onOpenSystem }) => {
    const feishinOk = Boolean(status?.feishin_connected);

    return (
      <header className="fixed top-0 left-0 right-0 z-40 bg-hifi-950/80 backdrop-blur-md border-b border-white/5 safe-top">
        <div className="max-w-md landscape:max-w-4xl mx-auto px-4 safe-x h-14 landscape:h-11 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <img
              src="/icons/icon-192.png"
              alt="Feishin"
              className="w-7 h-7 landscape:w-6 landscape:h-6 rounded-lg shadow-lg border border-white/10"
            />
            <span className="font-semibold tracking-tight text-white text-base landscape:text-sm">Feishin</span>
            <span className="text-[10px] uppercase font-bold tracking-widest px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
              Remote v2.0
            </span>
          </div>

          <button
            onClick={onOpenSystem}
            className="flex items-center space-x-2 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 transition border border-white/5 text-xs text-neutral-300"
            title="Bağlantı bilgileri"
          >
            <span className="relative flex h-2 w-2">
              {feishinOk && wsConnected ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </>
              ) : feishinOk ? (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400 animate-pulse"></span>
              ) : (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
              )}
            </span>
            <span className="font-mono text-[11px] landscape:text-[10px]">
              {feishinOk ? 'Bağlı' : 'Kapalı'}
            </span>
            {wsConnected ? (
              <Wifi className="w-3.5 h-3.5 landscape:w-3 landscape:h-3 text-neutral-400" />
            ) : feishinOk ? (
              <Wifi className="w-3.5 h-3.5 landscape:w-3 landscape:h-3 text-amber-400 animate-pulse" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 landscape:w-3 landscape:h-3 text-rose-400" />
            )}
          </button>
        </div>
      </header>
    );
  },
  (prev, next) =>
    prev.wsConnected === next.wsConnected &&
    prev.status?.feishin_connected === next.status?.feishin_connected &&
    prev.onOpenSystem === next.onOpenSystem
);
