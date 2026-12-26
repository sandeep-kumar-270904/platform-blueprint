import { io, Socket, ManagerOptions, SocketOptions } from 'socket.io-client';

const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export function getAuthToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem('token');
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

export function createAuthenticatedSocket(
  url: string = DEFAULT_API_URL,
  options: Partial<ManagerOptions & SocketOptions> = {}
): Socket {
  const token = getAuthToken();
  return io(url, {
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 4,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
    ...options,
    auth: {
      ...(options.auth || {}),
      token
    },
    withCredentials: true
  });
}

export function closeSocketCleanly(socket: Socket | null | undefined) {
  if (!socket) return;
  if (typeof socket.off === 'function') {
    socket.off();
  }
  if (socket.connected || typeof socket.once !== 'function') {
    socket.disconnect();
    return;
  }
  let closed = false;
  const finalize = () => {
    if (closed) return;
    closed = true;
    socket.disconnect();
  };
  socket.once('connect', finalize);
  socket.once('connect_error', finalize);
  if (typeof window !== 'undefined') {
    window.setTimeout(finalize, 2500);
  }
}
