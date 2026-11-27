import { createContext, useContext, useState, useCallback } from 'react';
import client from '../api/client';
import { clearApiCache } from '../api/cache';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('flood_user');
    return raw ? JSON.parse(raw) : null;
  });

  const login = useCallback(async (username, password) => {
    const { data } = await client.post('/auth/login', { username, password });
    localStorage.setItem('flood_token', data.token);
    localStorage.setItem('flood_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }, []);

  const cadreLogin = useCallback(async (phone, date_of_birth) => {
    const { data } = await client.post('/auth/cadre-login', { phone, date_of_birth });
    localStorage.setItem('flood_token', data.token);
    localStorage.setItem('flood_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('flood_token');
    localStorage.removeItem('flood_user');
    // Cached responses hold member PII scoped to the account that fetched them
    // — never let them survive into whoever logs in next on this device.
    clearApiCache();
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, login, cadreLogin, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export const ROLE_LABELS = {
  state_admin: 'State Administrator',
  district_admin: 'District Administrator',
  block_admin: 'Block Administrator',
  cadre: 'ASRLMS Cadre',
};
