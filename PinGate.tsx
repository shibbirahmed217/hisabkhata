import { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { useSettings } from "@/lib/settings";

const SESSION_KEY = "bm-pin-unlocked";

export function PinGate({ children }: { children: React.ReactNode }) {
  const { settings } = useSettings();
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!settings.pinEnabled || settings.pin.length !== 4) {
      setUnlocked(true);
      return;
    }
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "1") {
        setUnlocked(true);
      }
    } catch {
      // ignore
    }
  }, [settings.pinEnabled, settings.pin]);

  if (unlocked || !settings.pinEnabled || settings.pin.length !== 4) return <>{children}</>;

  const submit = () => {
    if (pin === settings.pin) {
      try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* ignore */ }
      setUnlocked(true);
      setErr("");
    } else {
      setErr("ভুল পিন। আবার চেষ্টা করুন।");
      setPin("");
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-5 bg-gradient-to-br from-slate-900 to-slate-800 px-6 text-white">
      <div className="grid h-20 w-20 place-items-center rounded-3xl bg-white/10 backdrop-blur-xl shadow-2xl">
        <ShieldCheck className="h-10 w-10 text-blue-300" />
      </div>
      <div className="text-center">
        <h1 className="text-2xl font-black">{settings.shopName}</h1>
        <p className="mt-1 text-sm font-bold opacity-80">অ্যাপ আনলক করতে ৪-অঙ্কের পিন দিন</p>
      </div>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`grid h-14 w-12 place-items-center rounded-2xl border-2 text-2xl font-black ${
              pin.length > i ? "border-blue-300 bg-white/20" : "border-white/25 bg-white/5"
            }`}
          >
            {pin.length > i ? "•" : ""}
          </div>
        ))}
      </div>
      {err && <p className="text-xs font-bold text-red-300">{err}</p>}
      <div className="grid grid-cols-3 gap-3">
        {["1","2","3","4","5","6","7","8","9","","0","⌫"].map((k, i) => (
          <button
            key={i}
            disabled={k === ""}
            onClick={() => {
              if (k === "⌫") setPin((v) => v.slice(0, -1));
              else if (k && pin.length < 4) {
                const next = pin + k;
                setPin(next);
                if (next.length === 4) {
                  setTimeout(() => {
                    if (next === settings.pin) {
                      try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* ignore */ }
                      setUnlocked(true);
                    } else {
                      setErr("ভুল পিন। আবার চেষ্টা করুন।");
                      setPin("");
                    }
                  }, 100);
                }
              }
            }}
            className={`h-14 w-16 rounded-2xl text-xl font-black transition ${
              k === ""
                ? "invisible"
                : "bg-white/10 backdrop-blur-sm active:scale-90 active:bg-white/20"
            }`}
          >
            {k}
          </button>
        ))}
      </div>
      <button
        onClick={submit}
        disabled={pin.length !== 4}
        className="mt-2 flex items-center gap-2 rounded-xl bg-blue-500 px-6 py-2.5 text-sm font-black shadow-2xl disabled:opacity-40"
      >
        <Lock className="h-4 w-4" /> আনলক করুন
      </button>
    </div>
  );
}
