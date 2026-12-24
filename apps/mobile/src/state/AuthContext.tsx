import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

import { login as loginApi } from "../api/endpoints";
import type { Member } from "../api/types";
import { getStoredJson, setStoredJson, storageKeys } from "../lib/storage";
import { setTelemetryMemberId } from "../telemetry/session";

interface AuthContextValue {
  token: string | null;
  member: Member | null;
  loading: boolean;
  login: (memberId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const savedToken = await getStoredJson<string>(storageKeys.token);
      const savedMember = await getStoredJson<Member>(storageKeys.member);
      setToken(savedToken);
      setMember(savedMember);
      setTelemetryMemberId(savedMember?.memberId ?? null);
      setLoading(false);
    })();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      member,
      loading,
      async login(memberId: string, password: string) {
        const result = await loginApi(memberId, password);
        setToken(result.token);
        setMember(result.member);
        setTelemetryMemberId(result.member.memberId);
        await Promise.all([
          setStoredJson(storageKeys.token, result.token),
          setStoredJson(storageKeys.member, result.member),
        ]);
      },
      async logout() {
        setToken(null);
        setMember(null);
        setTelemetryMemberId(null);
        await Promise.all([setStoredJson(storageKeys.token, null), setStoredJson(storageKeys.member, null)]);
      },
    }),
    [token, member, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
