import { useCallback, useEffect, useState } from "react";

export type Lang = "bn" | "en";
export type UISize = "standard" | "compact";
export type Theme = "light" | "dark";

export type AppSettings = {
  shopName: string;
  ownerName: string;
  ownerMobile: string;
  ownerImage?: string; // base64
  memoFooter: string;
  memoHeader: string;
  productImages: boolean;
  customerImages: boolean;
  pinEnabled: boolean;
  pin: string; // 4-digit, empty if not set
  language: Lang;
  uiSize: UISize;
  theme: Theme;
  bluetoothPrinter: string; // device name
  googleClientId: string;
  googleAutoSync: boolean;
  googleToken: string;
  googleTokenExpiry: number;
  googleEmail: string;
};

const KEY = "bm-settings-v1";
const DEFAULTS: AppSettings = {
  shopName: "",
  ownerName: "",
  ownerMobile: "",
  ownerImage: undefined,
  memoFooter: "ধন্যবাদ। আবার আসবেন। বিক্রিত মাল ফেরতযোগ্য নয়।",
  memoHeader: "CASH MEMO • ক্যাশ মেমো",
  productImages: true,
  customerImages: true,
  pinEnabled: false,
  pin: "",
  language: "bn",
  uiSize: "standard",
  theme: "light",
  bluetoothPrinter: "",
  googleClientId: "",
  googleAutoSync: false,
  googleToken: "",
  googleTokenExpiry: 0,
  googleEmail: "",
};

function read(): AppSettings {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
}

function applyThemeAndDir(s: AppSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", s.theme === "dark");
  root.setAttribute("dir", "ltr");
  root.setAttribute("lang", s.language);
}

function write(s: AppSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(s));
  applyThemeAndDir(s);
  window.dispatchEvent(new CustomEvent("bm-settings-change"));
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  useEffect(() => {
    const s = read();
    setSettings(s);
    applyThemeAndDir(s);
    const h = () => setSettings(read());
    window.addEventListener("bm-settings-change", h);
    window.addEventListener("storage", h);
    return () => {
      window.removeEventListener("bm-settings-change", h);
      window.removeEventListener("storage", h);
    };
  }, []);
  const patch = useCallback((p: Partial<AppSettings>) => {
    const next = { ...read(), ...p };
    write(next);
    setSettings(next);
  }, []);
  return { settings, patch };
}

export function getSettings(): AppSettings {
  return read();
}
