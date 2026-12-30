import { useState, useEffect, useRef, useCallback } from 'react';
import { api, clearStoredToken, getStoredToken } from '../api';

type MessageHandler = (event: string, data: any) => void;

export function useWebSocket(onMessage: MessageHandler, isAuthenticated: boolean = true) {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const heartbeatIntervalRef = useRef<number | null>(null);
  const livenessTimeoutRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const backoffRef = useRef<number>(1000);
  const onMessageRef = useRef<MessageHandler>(onMessage);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  const clearHeartbeat = () => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
    if (livenessTimeoutRef.current) {
      clearTimeout(livenessTimeoutRef.current);
      livenessTimeoutRef.current = null;
    }
  };

  const clearReconnectTimer = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
  };

  const connect = useCallback((force = false) => {
    if (!isAuthenticatedRef.current) {
      setIsConnected(false);
      return;
    }

    if (!force && socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    clearReconnectTimer();
    clearHeartbeat();
    if (socketRef.current) {
      const oldSocket = socketRef.current;
      socketRef.current = null;
      try { oldSocket.close(); } catch { /* ignore */ }
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        if (socketRef.current !== ws) {
          try { ws.close(); } catch { /* ignore */ }
          return;
        }
        const token = getStoredToken();
        if (token) {
          try {
            ws.send(JSON.stringify({ event: 'auth', token }));
          } catch { /* cookie auth may still be active */ }
        }
        lastActivityRef.current = Date.now();
        setIsConnected(true);
        setIsReconnecting(false);
        backoffRef.current = 1000;

        clearHeartbeat();
        heartbeatIntervalRef.current = window.setInterval(() => {
          if (socketRef.current !== ws) return;
          if (ws.readyState === WebSocket.OPEN) {
            if (Date.now() - lastActivityRef.current > 35000) {
              connect(true);
              return;
            }
            try { ws.send('ping'); } catch { connect(true); }
          } else if (ws.readyState !== WebSocket.CONNECTING) {
            connect(true);
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        if (socketRef.current !== ws) return;
        lastActivityRef.current = Date.now();
        if (livenessTimeoutRef.current) {
          clearTimeout(livenessTimeoutRef.current);
          livenessTimeoutRef.current = null;
        }
        try {
          const payload = JSON.parse(event.data);
          if (payload.event === 'ping') {
            if (ws.readyState === WebSocket.OPEN) {
              try { ws.send('pong'); } catch { /* ignore */ }
            }
            return;
          }
          if (payload.event === 'pong') return;
          if (payload.event) {
            onMessageRef.current(payload.event, payload.data);
          }
        } catch (e) {
          console.error('WS parse error', e);
        }
      };

      ws.onclose = (ev) => {
        if (socketRef.current !== ws) return;
        clearHeartbeat();
        setIsConnected(false);
        setIsReconnecting(true);
        socketRef.current = null;

        if (ev.code === 1008 && isAuthenticatedRef.current) {
          api.checkAuth()
            .then((res) => {
              if (!res?.authenticated) {
                clearStoredToken();
                window.dispatchEvent(new Event('auth_required'));
              }
            })
            .catch(() => { /* keep offline retry behavior on network error */ });
          return;
        }

        if (isAuthenticatedRef.current) {
          const timeout = backoffRef.current;
          backoffRef.current = Math.min(backoffRef.current * 1.5, 4000);
          clearReconnectTimer();
          reconnectTimeoutRef.current = window.setTimeout(() => connect(), timeout);
        }
      };

      ws.onerror = () => {
        if (socketRef.current !== ws) return;
        clearHeartbeat();
        try { ws.close(); } catch { /* ignore */ }
      };
    } catch {
      clearHeartbeat();
      setIsReconnecting(true);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      connect(true);
    } else {
      clearReconnectTimer();
      clearHeartbeat();
      if (socketRef.current) {
        const oldSocket = socketRef.current;
        socketRef.current = null;
        oldSocket.close();
      }
      setIsConnected(false);
    }

    return () => {
      clearReconnectTimer();
      clearHeartbeat();
      if (socketRef.current) {
        const oldSocket = socketRef.current;
        socketRef.current = null;
        oldSocket.close();
      }
    };
  }, [connect, isAuthenticated]);

  useEffect(() => {
    const handleWakeUp = () => {
      if (document.visibilityState === 'hidden' || !isAuthenticated) return;
      const ws = socketRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        connect(true);
        return;
      }
      try {
        const pingSentAt = Date.now();
        ws.send('ping');
        if (livenessTimeoutRef.current) clearTimeout(livenessTimeoutRef.current);
        livenessTimeoutRef.current = window.setTimeout(() => {
          if (socketRef.current === ws && lastActivityRef.current < pingSentAt) {
            connect(true);
          }
        }, 3000);
      } catch {
        connect(true);
      }
    };

    document.addEventListener('visibilitychange', handleWakeUp);
    window.addEventListener('focus', handleWakeUp);
    window.addEventListener('pageshow', handleWakeUp);
    window.addEventListener('online', handleWakeUp);

    return () => {
      document.removeEventListener('visibilitychange', handleWakeUp);
      window.removeEventListener('focus', handleWakeUp);
      window.removeEventListener('pageshow', handleWakeUp);
      window.removeEventListener('online', handleWakeUp);
    };
  }, [connect, isAuthenticated]);

  const reconnect = useCallback(() => {
    connect(true);
  }, [connect]);

  return { isConnected, isReconnecting, reconnect };
}
