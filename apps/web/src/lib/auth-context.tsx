"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { LoginInput, RegisterInput } from "@tourism-planner/shared";
import { ApiError, API_URL, rawFetch } from "./api-client";

interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  agencyId: string | null;
}

interface AuthContextValue {
  user: PublicUser | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: (path: string, options?: RequestInit) => Promise<unknown>;
  getAccessToken: () => string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Access tokens are short-lived and kept in memory only (never
  // localStorage) — a ref avoids stale closures inside apiFetch while still
  // triggering no unnecessary re-renders on refresh.
  const accessTokenRef = useRef<string | null>(null);

  const trySilentRefresh = useCallback(async () => {
    try {
      const result = (await rawFetch("/auth/refresh", { method: "POST" })) as { accessToken: string };
      accessTokenRef.current = result.accessToken;
      const me = (await rawFetch("/auth/me", { accessToken: result.accessToken })) as PublicUser;
      setUser(me);
    } catch {
      accessTokenRef.current = null;
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    trySilentRefresh();
  }, [trySilentRefresh]);

  const apiFetch = useCallback(async (path: string, options: RequestInit = {}) => {
    try {
      return await rawFetch(path, { ...options, accessToken: accessTokenRef.current });
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 401 && accessTokenRef.current) {
        const result = (await rawFetch("/auth/refresh", { method: "POST" })) as { accessToken: string };
        accessTokenRef.current = result.accessToken;
        return rawFetch(path, { ...options, accessToken: accessTokenRef.current });
      }
      throw err;
    }
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const result = (await rawFetch("/auth/login", { method: "POST", body: JSON.stringify(input) })) as {
      user: PublicUser;
      accessToken: string;
    };
    accessTokenRef.current = result.accessToken;
    setUser(result.user);
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const result = (await rawFetch("/auth/register", { method: "POST", body: JSON.stringify(input) })) as {
      user: PublicUser;
      accessToken: string;
    };
    accessTokenRef.current = result.accessToken;
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    await rawFetch("/auth/logout", { method: "POST" }).catch(() => undefined);
    accessTokenRef.current = null;
    setUser(null);
  }, []);

  const getAccessToken = useCallback(() => accessTokenRef.current, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, apiFetch, getAccessToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export { API_URL };
