"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { API_BASE, apiFetch, flushOfflineQueue, loginRole, wsBaseUrl } from "@/lib/api";
import {
  getOfflineQueue,
  loadAuthSession,
  loadCachedState,
  loadLang,
  saveCachedState,
  saveLang,
  type AuthSession,
} from "@/lib/cache";
import type { AuditLog, FullState, Lang } from "@/lib/types";

interface DrishtiContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  session: AuthSession | null;
  switchRole: (username: string) => Promise<void>;
  state: FullState | null;
  cachedAt: string | null;
  isOffline: boolean;
  queuedCount: number;
  auditLogs: AuditLog[];
  refreshState: () => Promise<void>;
  refreshAudit: (actionFilter?: string) => Promise<void>;
  toast: { message: string; tone: "info" | "success" | "warn" | "error" } | null;
  notify: (message: string, tone?: "info" | "success" | "warn" | "error") => void;
}

const DrishtiContext = createContext<DrishtiContextValue | null>(null);

export function DrishtiProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [state, setState] = useState<FullState | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [toast, setToast] = useState<DrishtiContextValue["toast"]>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string, tone: "info" | "success" | "warn" | "error" = "info") => {
    setToast({ message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    saveLang(l);
  }, []);

  const switchRole = useCallback(
    async (username: string) => {
      try {
        const s = await loginRole(username);
        setSession(s);
        notify(`Switched active role to ${s.display} (${s.role})`, "success");
      } catch (e) {
        notify(e instanceof Error ? e.message : "Role switch failed", "error");
      }
    },
    [notify]
  );

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as FullState;
      setState(data);
      saveCachedState(data);
      setCachedAt(new Date().toISOString());
      setIsOffline(Boolean(data.flags?.network_down));
    } catch {
      const cached = loadCachedState();
      if (cached) {
        setState(cached.state);
        setCachedAt(cached.cachedAt);
      }
      setIsOffline(true);
    }
    setQueuedCount(getOfflineQueue().length);
  }, []);

  const refreshAudit = useCallback(async (actionFilter = "") => {
    try {
      const q = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : "";
      const data = await apiFetch<{ logs: AuditLog[] }>(`/api/audit${q}`);
      setAuditLogs(data.logs || []);
    } catch {
      // keep existing audit logs when offline
    }
  }, []);

  // Init language, auth session, online listeners
  useEffect(() => {
    setLangState(loadLang("en"));
    const existing = loadAuthSession();
    if (existing) {
      setSession(existing);
    } else {
      loginRole("central_command")
        .then(setSession)
        .catch(() => { });
    }

    const onOnline = async () => {
      setIsOffline(false);
      const res = await flushOfflineQueue();
      setQueuedCount(res.remaining);
      if (res.sent > 0) {
        notify(`Back online: flushed ${res.sent} queued field action(s)`, "success");
      }
      refreshState();
    };
    const onOffline = () => setIsOffline(true);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [notify, refreshState]);

  // Live WebSocket + polling fallback
  useEffect(() => {
    refreshState();
    refreshAudit();

    let ws: WebSocket | null = null;
    const wsUrl = wsBaseUrl();
    if (wsUrl) {
      try {
        ws = new WebSocket(`${wsUrl}/ws/live`);
        ws.onmessage = (evt) => {
          try {
            const data = JSON.parse(evt.data) as FullState;
            setState(data);
            saveCachedState(data);
            setCachedAt(new Date().toISOString());
            setIsOffline(Boolean(data.flags?.network_down));
          } catch {
            // ignore malformed frames
          }
        };
      } catch {
        // fallback to polling
      }
    }

    const poll = setInterval(() => {
      refreshState();
      refreshAudit();
    }, 2000);

    return () => {
      clearInterval(poll);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [refreshAudit, refreshState]);

  return (
    <DrishtiContext.Provider
      value={{
        lang,
        setLang,
        session,
        switchRole,
        state,
        cachedAt,
        isOffline,
        queuedCount,
        auditLogs,
        refreshState,
        refreshAudit,
        toast,
        notify,
      }}
    >
      {children}
    </DrishtiContext.Provider>
  );
}

export function useDrishti(): DrishtiContextValue {
  const ctx = useContext(DrishtiContext);
  if (!ctx) throw new Error("useDrishti must be used inside DrishtiProvider");
  return ctx;
}
