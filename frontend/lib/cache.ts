"use client";

import type { FullState, Lang } from "./types";

const STATE_CACHE_KEY = "drishti_state_cache_v1";
const QUEUE_KEY = "drishti_offline_queue_v1";
const AUTH_KEY = "drishti_auth_session_v1";
const LANG_KEY = "drishti_lang_v1";

export interface QueuedAction {
  id: string;
  path: string;
  method: string;
  body?: unknown;
  label: string;
  createdAt: string;
}

export interface AuthSession {
  username: string;
  role: string;
  display: string;
  token: string;
}

export function saveCachedState(state: FullState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STATE_CACHE_KEY, JSON.stringify({ state, cachedAt: new Date().toISOString() }));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCachedState(): { state: FullState; cachedAt: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STATE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getOfflineQueue(): QueuedAction[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(action: Omit<QueuedAction, "id" | "createdAt">): QueuedAction[] {
  const q = getOfflineQueue();
  const next: QueuedAction[] = [
    ...q,
    {
      ...action,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  if (typeof window !== "undefined") {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  }
  return next;
}

export function setOfflineQueue(queue: QueuedAction[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function saveAuthSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTH_KEY, JSON.stringify(session));
}

export function loadAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLang(lang: Lang): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(LANG_KEY, lang);
}

export function loadLang(fallback: Lang = "en"): Lang {
  if (typeof window === "undefined") return fallback;
  const val = localStorage.getItem(LANG_KEY);
  return val === "en" || val === "te" || val === "hi" ? val : fallback;
}
