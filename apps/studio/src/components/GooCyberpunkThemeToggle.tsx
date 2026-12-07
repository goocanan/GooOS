"use client";

import { useState, useEffect } from "react";
import { Zap } from "lucide-react";

const STORAGE_KEY = "goo-oled-cyberpunk";
const SYNC_EVENT = "goo-oled-cyberpunk-change";

function applyCyberpunkClass(enabled: boolean) {
  if (enabled) {
    document.documentElement.classList.add("theme-oled-cyberpunk");
  } else {
    document.documentElement.classList.remove("theme-oled-cyberpunk");
  }
}

interface GooCyberpunkThemeToggleProps {
  headless?: boolean;
  collapsed?: boolean;
}

export function GooCyberpunkThemeToggle({
  headless = false,
  collapsed = false,
}: GooCyberpunkThemeToggleProps) {
  const [isCyberpunk, setIsCyberpunk] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem(STORAGE_KEY);
    // Default to true or check saved preference
    const enabled = saved === "true" || saved === null;
    setIsCyberpunk(enabled);
    applyCyberpunkClass(enabled);

    const handleSync = (event: Event) => {
      const next = (event as CustomEvent<boolean>).detail;
      if (typeof next === "boolean") {
        setIsCyberpunk(next);
        applyCyberpunkClass(next);
      }
    };
    window.addEventListener(SYNC_EVENT, handleSync);
    return () => window.removeEventListener(SYNC_EVENT, handleSync);
  }, []);

  const toggleTheme = () => {
    const nextState = !isCyberpunk;
    setIsCyberpunk(nextState);
    localStorage.setItem(STORAGE_KEY, String(nextState));
    applyCyberpunkClass(nextState);
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: nextState }));
  };

  if (headless || !mounted) return null;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle OLED Cyberpunk Mode"
      title={isCyberpunk ? "OLED Cyberpunk: ON" : "OLED Cyberpunk: OFF"}
      className={`w-full group flex items-center gap-2.5 px-3 py-2 rounded-xl font-mono text-[11px] font-bold transition-all duration-200 border cursor-pointer ${
        collapsed ? "justify-center px-2" : "justify-between"
      } ${
        isCyberpunk
          ? "bg-black/90 text-[#00F0FF] border-[#00F0FF]/50 shadow-[0_0_15px_rgba(0,240,255,0.2)] hover:border-[#00F0FF] hover:shadow-[0_0_20px_rgba(0,240,255,0.35)]"
          : "bg-slate-900/70 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white"
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <Zap
          className={`w-4 h-4 shrink-0 ${
            isCyberpunk ? "text-[#00F0FF] fill-[#00F0FF]" : "text-amber-400"
          }`}
        />
        {!collapsed && (
          <span className="truncate">
            {isCyberpunk ? "OLED CYBERPUNK: ON" : "OLED CYBERPUNK: OFF"}
          </span>
        )}
      </span>
      {!collapsed && (
        <span
          className={`flex h-2 w-2 shrink-0 rounded-full ${
            isCyberpunk ? "bg-[#00FF66] animate-pulse" : "bg-slate-500"
          }`}
        />
      )}
    </button>
  );
}
