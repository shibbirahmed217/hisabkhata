import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LayoutDashboard, Landmark, Package, Receipt, Settings } from "lucide-react";
import TransactionsScreen from "@/screens/TransactionsScreen";
import InventoryScreen from "@/screens/InventoryScreen";
import BankScreen from "@/screens/BankScreen";
import DashboardScreen from "@/screens/DashboardScreen";
import SettingsScreen from "@/screens/SettingsScreen";
import { useSettings } from "@/lib/settings";
import { tr } from "@/lib/i18n";
import { PinGate } from "@/components/PinGate";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "হিসাবখাতা — HisabKhata Business Ledger" },
      { name: "description", content: "বাংলায় গ্রাহক, স্টক ও ব্যাংক হিসাব ম্যানেজ করুন।" },
    ],
  }),
  component: AppHome,
});

type Tab = "tx" | "stock" | "bank" | "dash" | "settings";

function AppHome() {
  const [tab, setTab] = useState<Tab>("tx");
  const { settings } = useSettings();
  const lang = settings.language;
  const compact = settings.uiSize === "compact";
  // Gate render until after mount so SSR-empty state can't clash with
  // localStorage-hydrated numbers (fixes blank flash + hydration mismatch).
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return <div style={{ minHeight: "100dvh" }} />;

  const TABS: { id: Tab; labelKey: string; icon: typeof Receipt }[] = [
    { id: "tx", labelKey: "nav_tx", icon: Receipt },
    { id: "stock", labelKey: "nav_stock", icon: Package },
    { id: "bank", labelKey: "nav_bank", icon: Landmark },
    { id: "dash", labelKey: "nav_dash", icon: LayoutDashboard },
    { id: "settings", labelKey: "nav_settings", icon: Settings },
  ];

  return (
    <PinGate>
      <div
        className={`mx-auto flex min-h-[100dvh] max-w-md flex-col bg-transparent ${compact ? "ui-compact" : ""}`}
        style={{ fontFamily: "Kalpurush, system-ui, sans-serif", fontSize: compact ? "15px" : undefined }}
      >
        <main className="flex-1 pb-24">
          {tab === "tx" && <TransactionsScreen />}
          {tab === "stock" && <InventoryScreen />}
          {tab === "bank" && <BankScreen />}
          {tab === "dash" && <DashboardScreen />}
          {tab === "settings" && <SettingsScreen />}
        </main>

        <nav
          className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-border bg-card/95 backdrop-blur-xl safe-bottom"
          aria-label="মূল নেভিগেশন"
        >
          <div className="grid grid-cols-5">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              const label = tr(t.labelKey, lang);
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex flex-col items-center gap-1 px-1 ${compact ? "py-2" : "py-2.5"} transition active:scale-95`}
                >
                  <div className={`grid ${compact ? "h-8 w-10" : "h-9 w-11"} place-items-center rounded-xl transition ${active ? "gradient-primary text-primary-foreground shadow-card" : "text-muted-foreground"}`}>
                    <Icon className={compact ? "h-4 w-4" : "h-5 w-5"} strokeWidth={active ? 2.5 : 2} />
                  </div>
                  <span className={`text-[10px] font-bold ${active ? "text-foreground" : "text-muted-foreground"}`}>
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </PinGate>
  );
}
