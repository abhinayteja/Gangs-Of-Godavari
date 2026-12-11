"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { TRANSLATIONS, type Dictionary } from "@/lib/i18n/translations";
import type {
  BookingRecord,
  Ghat,
  LanguageCode,
  SituationSummary,
} from "@/lib/iccc/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface PortalContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: Dictionary;
  bigButtonMode: boolean;
  toggleBigButtonMode: () => void;
  lowDataMode: boolean;
  toggleLowDataMode: () => void;
  summary: SituationSummary | null;
  ghats: Ghat[];
  secondsAgo: number;
  refreshLiveData: () => Promise<void>;
  triggerICCCSync: () => Promise<void>;
  savedBookings: BookingRecord[];
  saveBookingOffline: (booking: BookingRecord) => void;
  speakText: (text: string, langOverride?: LanguageCode) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const STORAGE_BOOKINGS_KEY = "pushkara_offline_passes_v1";
const STORAGE_PREFS_KEY = "pushkara_ui_prefs_v1";

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>("en");
  const [bigButtonMode, setBigButtonMode] = useState(false);
  const [lowDataMode, setLowDataMode] = useState(false);
  const [summary, setSummary] = useState<SituationSummary | null>(null);
  const [ghats, setGhats] = useState<Ghat[]>([]);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [savedBookings, setSavedBookings] = useState<BookingRecord[]>([]);

  // Restore offline passes, preferences, & auto-detect browser language
  useEffect(() => {
    try {
      const rawBookings = localStorage.getItem(STORAGE_BOOKINGS_KEY);
      if (rawBookings) {
        setSavedBookings(JSON.parse(rawBookings) as BookingRecord[]);
      }
      const rawPrefs = localStorage.getItem(STORAGE_PREFS_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as {
          language?: LanguageCode;
          bigButtonMode?: boolean;
          lowDataMode?: boolean;
        };
        if (parsed.language) setLanguageState(parsed.language);
        if (typeof parsed.bigButtonMode === "boolean")
          setBigButtonMode(parsed.bigButtonMode);
        if (typeof parsed.lowDataMode === "boolean")
          setLowDataMode(parsed.lowDataMode);
      } else if (typeof navigator !== "undefined") {
        const navLang = navigator.language.toLowerCase();
        if (navLang.startsWith("te")) setLanguageState("te");
        else if (navLang.startsWith("hi")) setLanguageState("hi");
        else if (navLang.startsWith("ta")) setLanguageState("ta");
      }
    } catch {
      // ignore storage errors
    }

    // Register PWA Service Worker (Phase 5)
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.bigButton = bigButtonMode ? "true" : "false";
    try {
      localStorage.setItem(
        STORAGE_PREFS_KEY,
        JSON.stringify({ language, bigButtonMode, lowDataMode })
      );
    } catch {
      // ignore
    }
  }, [language, bigButtonMode, lowDataMode]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
  }, []);

  const toggleBigButtonMode = useCallback(() => {
    setBigButtonMode((prev) => !prev);
  }, []);

  const toggleLowDataMode = useCallback(() => {
    setLowDataMode((prev) => !prev);
  }, []);

  const refreshLiveData = useCallback(async () => {
    try {
      const res = await fetch("/api/ghats/live", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        summary: SituationSummary;
        ghats: Ghat[];
      };
      setSummary(data.summary);
      setGhats(data.ghats);
      setSecondsAgo(data.summary.seconds_since_sync);
    } catch {
      // Offline mode: keep cached state
    }
  }, []);

  const triggerICCCSync = useCallback(async () => {
    try {
      await fetch("/api/iccc/sync", { method: "POST" });
      await refreshLiveData();
    } catch {
      // ignore offline
    }
  }, [refreshLiveData]);

  // Initial fetch + SSE Realtime stream + Supabase Realtime channel (Phase 6)
  useEffect(() => {
    refreshLiveData();

    let evtSource: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      evtSource = new EventSource("/api/iccc/stream");
      evtSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as {
            type: string;
            summary?: SituationSummary;
          };
          if (parsed.summary) {
            setSummary(parsed.summary);
            setSecondsAgo(parsed.summary.seconds_since_sync);
            refreshLiveData();
          }
        } catch {
          // ignore
        }
      };
    }

    // Supabase Realtime subscription when NEXT_PUBLIC_SUPABASE_URL is set
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      ? supabase
          .channel("ghats-live")
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "ghats" },
            () => {
              refreshLiveData();
            }
          )
          .subscribe()
      : null;

    // 30-second client poll backup & 1-second timer tick
    const syncTimer = setInterval(() => {
      refreshLiveData();
    }, 30_000);

    const tickTimer = setInterval(() => {
      setSecondsAgo((s) => s + 1);
    }, 1000);

    return () => {
      if (evtSource) evtSource.close();
      if (channel && supabase) supabase.removeChannel(channel);
      clearInterval(syncTimer);
      clearInterval(tickTimer);
    };
  }, [refreshLiveData]);

  const saveBookingOffline = useCallback((booking: BookingRecord) => {
    setSavedBookings((prev) => {
      const next = [booking, ...prev.filter((b) => b.id !== booking.id)].slice(
        0,
        20
      );
      try {
        localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const speakText = useCallback(
    (text: string, langOverride?: LanguageCode) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window))
        return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const targetLang = langOverride || language;
      utter.lang =
        targetLang === "te"
          ? "te-IN"
          : targetLang === "hi"
          ? "hi-IN"
          : targetLang === "ta"
          ? "ta-IN"
          : "en-IN";
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    },
    [language]
  );

  const value = useMemo<PortalContextValue>(
    () => ({
      language,
      setLanguage,
      t: TRANSLATIONS[language],
      bigButtonMode,
      toggleBigButtonMode,
      lowDataMode,
      toggleLowDataMode,
      summary,
      ghats,
      secondsAgo,
      refreshLiveData,
      triggerICCCSync,
      savedBookings,
      saveBookingOffline,
      speakText,
    }),
    [
      language,
      setLanguage,
      bigButtonMode,
      toggleBigButtonMode,
      lowDataMode,
      toggleLowDataMode,
      summary,
      ghats,
      secondsAgo,
      refreshLiveData,
      triggerICCCSync,
      savedBookings,
      saveBookingOffline,
      speakText,
    ]
  );

  return (
    <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error("usePortal must be used inside PortalProvider");
  }
  return ctx;
}
