import { useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { createAuthenticatedSocket, closeSocketCleanly } from '@/lib/socket';
import { useAuth } from '@/hooks/useAuth';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const useSocket = () => {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!user && !token) {
      setSocket(null);
      return;
    }

    const newSocket = createAuthenticatedSocket(API_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 3,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
    });

    setSocket(newSocket);

    return () => {
      closeSocketCleanly(newSocket);
      setSocket(null);
    };
  }, [user?.id, token]);

  return socket;
};
