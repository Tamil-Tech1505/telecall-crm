import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('educall_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('educall_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => {
        const fetchedUser = res.data?.data?.user || null;
        setUser(fetchedUser);
        if (fetchedUser) {
          localStorage.setItem('educall_user', JSON.stringify(fetchedUser));
        }
      })
      .catch(() => {
        localStorage.removeItem('educall_token');
        localStorage.removeItem('educall_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedUser } = res.data.data;
    localStorage.setItem('educall_token', token);
    localStorage.setItem('educall_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
    return loggedUser;
  }

  async function logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    } finally {
      localStorage.removeItem('educall_token');
      localStorage.removeItem('educall_user');
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, isAdmin: user?.role === 'admin', login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
