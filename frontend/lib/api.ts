"use client";

import { enqueueOfflineAction, getOfflineQueue, loadAuthSession, saveAuthSession, setOfflineQueue, type AuthSession } from "./cache";

// Use same-origin relative path so Next.js rewrites proxy /api/* cleanly on any public URL
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "";

export function wsBaseUrl(): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
    return "ws://127.0.0.1:8000";
  }
  return null;
}

export async function loginRole(username: string, password = "demo"): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Login failed" }));
    throw new Error(err.detail || "Login failed");
  }
  const data = await res.json();
  const session: AuthSession = {
    username: data.username,
    role: data.role,
    display: data.display,
    token: data.token,
  };
  saveAuthSession(session);
  return session;
}

export async function ensureRoleLogin(preferredUser: string): Promise<AuthSession> {
  const existing = loadAuthSession();
  if (existing && existing.username === preferredUser) {
    return existing;
  }
  return loginRole(preferredUser);
}

export async function apiFetch<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null; queueOnOffline?: boolean; label?: string } = {}
): Promise<T> {
  const method = options.method || "GET";
  const token = options.token ?? loadAuthSession()?.token ?? null;
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (typeof navigator !== "undefined" && !navigator.onLine && options.queueOnOffline && method !== "GET") {
    enqueueOfflineAction({ path, method, body: options.body, label: options.label || path });
    throw new Error("OFFLINE_QUEUED");
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (
      options.queueOnOffline &&
      method !== "GET" &&
      (err instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine))
    ) {
      enqueueOfflineAction({ path, method, body: options.body, label: options.label || path });
      throw new Error("OFFLINE_QUEUED");
    }
    throw err;
  }
}

export async function flushOfflineQueue(): Promise<{ sent: number; remaining: number }> {
  const queue = getOfflineQueue();
  if (!queue.length) return { sent: 0, remaining: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { sent: 0, remaining: queue.length };
  }

  const token = loadAuthSession()?.token ?? null;
  const remaining = [...queue];
  let sent = 0;

  while (remaining.length > 0) {
    const item = remaining[0];
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${API_BASE}${item.path}`, {
        method: item.method,
        headers,
        body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
      });
      if (!res.ok) break;
      remaining.shift();
      sent += 1;
    } catch {
      break;
    }
  }
  setOfflineQueue(remaining);
  return { sent, remaining: remaining.length };
}
