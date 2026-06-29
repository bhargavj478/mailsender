import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { User } from "@workspace/api-client-react";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { getMe, refreshToken as apiRefresh } from "@workspace/api-client-react";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (accessToken: string, refreshToken: string, user: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [, setLocation] = useLocation();
  const refreshingRef = useRef<Promise<string | null> | null>(null);

  const doLogout = () => {
    localStorage.removeItem("mf_access_token");
    localStorage.removeItem("mf_refresh_token");
    setUser(null);
    setLocation("/login");
  };

  const tryRefresh = async (): Promise<string | null> => {
    if (refreshingRef.current) return refreshingRef.current;

    const rt = localStorage.getItem("mf_refresh_token");
    if (!rt) return null;

    refreshingRef.current = (async () => {
      try {
        const result = await apiRefresh({ data: { refreshToken: rt } }) as any;
        const { accessToken, refreshToken: newRt } = result;
        localStorage.setItem("mf_access_token", accessToken);
        localStorage.setItem("mf_refresh_token", newRt);
        return accessToken as string;
      } catch {
        doLogout();
        return null;
      } finally {
        refreshingRef.current = null;
      }
    })();

    return refreshingRef.current;
  };

  useEffect(() => {
    setAuthTokenGetter(async () => {
      const token = localStorage.getItem("mf_access_token");
      if (!token) return null;

      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        const expiresInMs = payload.exp * 1000 - Date.now();
        if (expiresInMs < 60_000) {
          return await tryRefresh();
        }
      } catch {
        return token;
      }

      return token;
    });

    const initAuth = async () => {
      const token = localStorage.getItem("mf_access_token");
      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        const userData = await getMe();
        setUser(userData);
      } catch (error: any) {
        if (error?.status === 401) {
          const newToken = await tryRefresh();
          if (newToken) {
            try {
              const userData = await getMe();
              setUser(userData);
            } catch {
              doLogout();
            }
          }
        } else {
          doLogout();
        }
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = (accessToken: string, refreshToken: string, userData: User) => {
    localStorage.setItem("mf_access_token", accessToken);
    localStorage.setItem("mf_refresh_token", refreshToken);
    setUser(userData);
    setLocation("/dashboard");
  };

  const logout = () => {
    doLogout();
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
