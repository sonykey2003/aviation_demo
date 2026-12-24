import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Member } from "../api/types";
import { clearAuthStorage, getMember, getToken, setMember, setToken } from "../lib/storage";
import { setTelemetryMemberId } from "../telemetry";

interface AuthState {
  token: string | null;
  member: Member | null;
  login: (token: string, member: Member) => void;
  updateMember: (member: Member | null) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [member, setMemberState] = useState<Member | null>(() => getMember());

  useEffect(() => {
    setTelemetryMemberId(member?.memberId ?? null);
  }, [member]);

  const value = useMemo<AuthState>(
    () => ({
      token,
      member,
      login: (nextToken, nextMember) => {
        setToken(nextToken);
        setMember(nextMember);
        setTelemetryMemberId(nextMember.memberId);
        setTokenState(nextToken);
        setMemberState(nextMember);
      },
      updateMember: (nextMember) => {
        setMember(nextMember);
        setMemberState(nextMember);
      },
      logout: () => {
        clearAuthStorage();
        setTelemetryMemberId(null);
        setTokenState(null);
        setMemberState(null);
      }
    }),
    [member, token]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
