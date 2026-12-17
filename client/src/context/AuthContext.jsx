import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [collegeProfile, setCollegeProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savedIds, setSavedIds] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const loadStudentData = useCallback(async () => {
    try {
      const [savedRes, regRes, colRes] = await Promise.all([
        apiFetch('/student/saved'),
        apiFetch('/student/registrations'),
        apiFetch('/student/college-profile').catch(() => ({ profile: null })),
      ]);
      setSavedIds(savedRes.ids || []);
      setRegistrations(regRes.registrations || []);
      setCollegeProfile(colRes?.profile || null);
    } catch {
      setSavedIds([]);
      setRegistrations([]);
      setCollegeProfile(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch('/auth/session');
      if (data?.authenticated && data.user) {
        setUser(data.user);
        await loadStudentData();
      } else {
        if (getToken()) setToken('');
        setUser(null);
        setCollegeProfile(null);
        setSavedIds([]);
        setRegistrations([]);
      }
    } catch {
      setToken('');
      setUser(null);
      setCollegeProfile(null);
      setSavedIds([]);
      setRegistrations([]);
    } finally {
      setLoading(false);
    }
  }, [loadStudentData]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token);
    setUser(data.user);
    await loadStudentData();
    return data.user;
  };

  const register = async (payload) => {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setToken(data.token);
    setUser(data.user);
    await loadStudentData();
    return data.user;
  };

  const logout = () => {
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setToken('');
    setUser(null);
    setCollegeProfile(null);
    setSavedIds([]);
    setRegistrations([]);
  };

  const updateProfile = async (payload) => {
    const data = await apiFetch('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setUser(data.user);
    return data.user;
  };

  const saveCollegeProfile = async (payload) => {
    const data = await apiFetch('/student/college-profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setCollegeProfile(data.profile);
    await refreshUser();
    return data.profile;
  };

  const clearSavedLocation = async () => {
    await apiFetch('/student/college-profile/location', { method: 'DELETE' });
    setCollegeProfile((prev) =>
      prev ? { ...prev, latitude: null, longitude: null, deviceLocation: null, locationPermission: 'prompt' } : null
    );
  };

  const toggleSave = async (hackathonId) => {
    if (!user) {
      throw new Error('AUTH_REQUIRED');
    }
    const isSaved = savedIds.includes(hackathonId);
    if (isSaved) {
      await apiFetch(`/student/saved/${hackathonId}`, { method: 'DELETE' });
      setSavedIds((prev) => prev.filter((id) => id !== hackathonId));
      return false;
    } else {
      await apiFetch(`/student/saved/${hackathonId}`, { method: 'POST' });
      setSavedIds((prev) => [...prev, hackathonId]);
      return true;
    }
  };

  const trackRegistration = async (hackathonId, payload = { status: 'registered' }) => {
    if (!user) return null;
    const data = await apiFetch(`/student/registrations/${hackathonId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setRegistrations((prev) => [data.registration, ...prev]);
    return data.registration;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        collegeProfile,
        loading,
        savedIds,
        registrations,
        login,
        register,
        logout,
        refreshUser,
        updateProfile,
        saveCollegeProfile,
        clearSavedLocation,
        toggleSave,
        trackRegistration,
        loadStudentData,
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
