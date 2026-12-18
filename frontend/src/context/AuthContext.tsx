import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';

interface User {
  id: number;
  public_user_id?: string;
  email: string;
  full_name?: string;
  is_active: boolean;
  plan_tier?: string;
  plan_days_left?: number;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isInitializing: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (email: string, pass: string, name?: string, otpCode?: string) => Promise<void>;
  googleLogin: (idToken: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const clearAccountCaches = () => {
  try {
    localStorage.removeItem('autopilot_user_cache');
    localStorage.removeItem('autopilot_options_portfolio_cache');
    localStorage.removeItem('autopilot_options_comparison_cache');
    localStorage.removeItem('autopilot_options_chain_cache');
  } catch {
    // ignore storage errors
  }
};

const readCachedUser = (): User | null => {
  try {
    const raw = localStorage.getItem('autopilot_user_cache');
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialToken = localStorage.getItem('autopilot_token');
  const initialUser = initialToken ? readCachedUser() : null;
  const [user, setUser] = useState<User | null>(initialUser);
  const [token, setToken] = useState<string | null>(initialToken);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(Boolean(initialToken && !initialUser));

  // Restore active session (/api/auth/me) if token exists; only log out on explicit 401/403
  useEffect(() => {
    const restoreSession = async () => {
      const existingToken = localStorage.getItem('autopilot_token');
      if (!existingToken) {
        setIsInitializing(false);
        return;
      }
      try {
        const me = await api.getMe();
        localStorage.setItem('autopilot_user_cache', JSON.stringify(me));
        setUser(me);
      } catch (err: any) {
        if (err?.status === 401 || err?.status === 403) {
          localStorage.removeItem('autopilot_token');
          localStorage.removeItem('autopilot_user_cache');
          setToken(null);
          setUser(null);
        }
      } finally {
        setIsInitializing(false);
      }
    };
    restoreSession();
  }, []);

  const login = async (email: string, pass: string) => {
    setIsLoading(true);
    try {
      const data = await api.login(email, pass);
      clearAccountCaches();
      localStorage.setItem('autopilot_token', data.access_token);
      localStorage.setItem('autopilot_user_cache', JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (email: string, pass: string, name?: string, otpCode?: string) => {
    setIsLoading(true);
    try {
      const data = await api.register(email, pass, name, otpCode);
      clearAccountCaches();
      localStorage.setItem('autopilot_token', data.access_token);
      localStorage.setItem('autopilot_user_cache', JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
    } finally {
      setIsLoading(false);
    }
  };

  const googleLogin = async (idToken: string) => {
    setIsLoading(true);
    try {
      const data = await api.googleLogin(idToken);
      clearAccountCaches();
      localStorage.setItem('autopilot_token', data.access_token);
      localStorage.setItem('autopilot_user_cache', JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    void api.logoutSession();
    clearAccountCaches();
    localStorage.removeItem('autopilot_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, isInitializing, login, register, googleLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
