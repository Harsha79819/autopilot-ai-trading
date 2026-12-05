import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';

interface User {
  id: number;
  email: string;
  full_name?: string;
  is_active: boolean;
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
    localStorage.removeItem('autopilot_options_portfolio_cache');
    localStorage.removeItem('autopilot_options_comparison_cache');
    localStorage.removeItem('autopilot_options_chain_cache');
  } catch {
    // ignore storage errors
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialToken = localStorage.getItem('autopilot_token');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(initialToken);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(Boolean(initialToken));

  // Restore active session (/api/auth/me) if token exists; otherwise show Welcome Login Gate
  useEffect(() => {
    const restoreSession = async () => {
      const existingToken = localStorage.getItem('autopilot_token');
      if (!existingToken) {
        setIsInitializing(false);
        return;
      }
      try {
        const me = await api.getMe();
        setUser(me);
      } catch {
        localStorage.removeItem('autopilot_token');
        setToken(null);
        setUser(null);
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
      setToken(data.access_token);
      setUser(data.user);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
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
