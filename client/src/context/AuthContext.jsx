import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [assignedRoom, setAssignedRoom] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setAssignedRoom(null);
      setLoading(false);
      return null;
    }

    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setAssignedRoom(data.assignedRoom || null);
      return data;
    } catch (_err) {
      setStoredToken(null);
      setUser(null);
      setAssignedRoom(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const loginUser = async (credentials) => {
    const data = await api.post('/auth/login', credentials);
    setStoredToken(data.token);
    await refreshProfile();
    return data;
  };

  const registerUser = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setStoredToken(data.token);
    await refreshProfile();
    return data;
  };

  const loginAdmin = async (credentials) => {
    const data = await api.post('/auth/admin/login', credentials);
    setStoredToken(data.token);
    await refreshProfile();
    return data;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setAssignedRoom(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        assignedRoom,
        loading,
        refreshProfile,
        loginUser,
        registerUser,
        loginAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
