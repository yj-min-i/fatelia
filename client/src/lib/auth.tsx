import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api } from './api';

export interface User {
  id: string; username: string; nickname: string; avatarColor: string; isAdmin: boolean; createdAt: number;
  email: string | null; emailVerified: boolean; hasPassword: boolean; suspendedUntil: number | null; suspendReason: string | null;
  providers?: { provider: 'google' | 'kakao' | 'apple'; email: string | null; linkedAt: number }[];
}
interface AuthCtx { user: User | null; loading: boolean; /** 포트폴리오 데모: 계정·결제 없이 이용 */ portfolio: boolean; serverDown: boolean; refresh: () => Promise<void>; setUser: (u: User | null) => void; logout: () => Promise<void> }
const Ctx = createContext<AuthCtx>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverDown, setServerDown] = useState(false);
  const [portfolio, setPortfolio] = useState(false);
  const refresh = useCallback(async () => {
    try { const r = await api<{ user: User | null; portfolio?: boolean }>('/api/auth/me'); setUser(r.user); setPortfolio(!!r.portfolio); setServerDown(false); }
    catch { setServerDown(true); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const logout = useCallback(async () => { try { await api('/api/auth/logout', { method: 'POST' }); } finally { setUser(null); } }, []);
  return <Ctx.Provider value={{ user, loading, portfolio, serverDown, refresh, setUser, logout }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
