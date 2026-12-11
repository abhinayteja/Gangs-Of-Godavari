"use client";

import React from "react";
import type { Lang } from "@/lib/types";

interface Props {
  lang: Lang;
  onChange: (l: Lang) => void;
}

const LABELS: Array<{ code: Lang; label: string }> = [
  { code: "te", label: "తెలుగు" },
  { code: "en", label: "EN" },
  { code: "hi", label: "हिंदी" },
];

export default function LanguageToggle({ lang, onChange }: Props) {
  return (
    <div
      className="inline-flex rounded-[10px] border border-sand bg-paper p-0.5"
      role="group"
      aria-label="Language toggle"
    >
      {LABELS.map((item) => {
        const active = lang === item.code;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => onChange(item.code)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[8px] transition-colors ${
              active
                ? "bg-terracotta text-white"
                : "text-ink/75 hover:text-ink hover:bg-sand/60"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
