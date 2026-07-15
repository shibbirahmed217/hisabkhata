import { useMemo } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Landmark,
  Package,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { bankBalance, bn, partyBalance, useDB } from "@/lib/store";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";

export default function DashboardScreen() {
  const { db } = useDB();
  const { settings } = useSettings();
  const t = useT();

  const stats = useMemo(() => {
    let custDue = 0;
    let supDue = 0;
    let cashIn = 0;
    let cashOut = 0;
    for (const p of db.parties) {
      const b = partyBalance(p);
      if (p.kind === "customer") {
        custDue += Math.max(0, b.due);
        cashIn += b.totalReceived;
      } else {
        supDue += Math.max(0, b.due);
        cashOut += b.totalReceived;
      }
    }

    let stockValue = 0;
    let totalProfit = 0;
    let itemCount = 0;
    for (const p of db.products) {
      stockValue += p.stock * p.sellPrice;
      totalProfit += p.sold * (p.sellPrice - p.buyPrice);
      itemCount += p.stock;
    }

    let bankTotal = 0;
    for (const b of db.banks) bankTotal += bankBalance(b).balance;

    const cashOnHand = cashIn - cashOut;
    return {
      custDue,
      supDue,
      cashOnHand,
      stockValue,
      totalProfit,
      bankTotal,
      itemCount,
      bankCount: db.banks.length,
    };
  }, [db]);

  const today = new Date();
  const dateStr = today.toLocaleDateString(settings.language === "en" ? "en-GB" : "bn-BD", {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
  });

  return (
    <div className="flex flex-col gap-3 px-4 pb-28 pt-3">
      {/* Greeting */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-foreground">{t("nav_dash")}</h1>
          <p className="text-sm font-semibold text-muted-foreground">{dateStr}</p>
        </div>
        <div className="grid h-10 w-10 place-items-center rounded-full gradient-accent shadow-card">
          <Sparkles className="h-5 w-5 text-accent-foreground" />
        </div>
      </div>

      {/* Hero — Due vs Payable highlight (no totals/net-worth) */}
      <div className="grid grid-cols-2 gap-2.5">
        <HeroCard
          tone="success"
          icon={<ArrowUpRight className="h-5 w-5" />}
          label={t("dash_total_due")}
          amount={stats.custDue}
        />
        <HeroCard
          tone="danger"
          icon={<ArrowDownRight className="h-5 w-5" />}
          label={t("dash_total_payable")}
          amount={stats.supDue}
        />
      </div>

      {/* Quick stats grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <KpiCard
          icon={<Wallet className="h-5 w-5" />}
          label={t("dash_cash_on_hand")}
          amount={stats.cashOnHand}
          tint="primary"
        />
        <KpiCard
          icon={<Landmark className="h-5 w-5" />}
          label={t("dash_bank_balance")}
          amount={stats.bankTotal}
          tint="accent"
          sub={`${bn(stats.bankCount)} ${t("dash_accounts_suffix")}`}
        />
        <KpiCard
          icon={<Package className="h-5 w-5" />}
          label={t("dash_stock_value")}
          amount={stats.stockValue}
          tint="warning"
          sub={`${bn(stats.itemCount)} ${t("dash_items_suffix")}`}
        />
        <KpiCard
          icon={<TrendingUp className="h-5 w-5" />}
          label={t("dash_total_profit")}
          amount={stats.totalProfit}
          tint="success"
        />
      </div>

      {/* Receivable vs Payable bar */}
      <Section title={t("dash_receivable_vs_payable")}>
        <ComparisonBar receivable={stats.custDue} payable={stats.supDue} receivableLabel={t("dash_receivable_short")} payableLabel={t("dash_payable_short")} />
      </Section>

      {/* Footer note */}
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 px-4 py-2">
        <Banknote className="h-4 w-4 text-muted-foreground" />
        <p className="text-xs font-semibold text-muted-foreground">
          {t("dash_realtime_note")}
        </p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-extrabold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      {children}
    </div>
  );
}

function HeroCard({
  tone,
  icon,
  label,
  amount,
}: {
  tone: "success" | "danger";
  icon: React.ReactNode;
  label: string;
  amount: number;
}) {
  const isSuccess = tone === "success";
  return (
    <div
      className={`relative overflow-hidden rounded-3xl p-3 shadow-elevated ${
        isSuccess
          ? "bg-[color:var(--success)]/10 border border-[color:var(--success)]/30"
          : "bg-destructive/10 border border-destructive/30"
      }`}
    >
      <div className="flex items-center gap-2">
        <div
          className={`grid h-8 w-8 place-items-center rounded-xl ${
            isSuccess
              ? "bg-[color:var(--success)] text-white"
              : "bg-destructive text-destructive-foreground"
          }`}
        >
          {icon}
        </div>
        <p className="text-sm font-extrabold text-foreground">{label}</p>
      </div>
      <p
        className={`mt-2 text-2xl font-black leading-tight ${
          isSuccess ? "text-[color:var(--success)]" : "text-destructive"
        }`}
      >
        ৳ {bn(amount)}
      </p>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  amount,
  tint,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  amount: number;
  tint: "primary" | "success" | "danger" | "warning" | "accent";
  sub?: string;
}) {
  const tintBg = {
    primary: "bg-primary/10 text-primary",
    success: "bg-[color:var(--success)]/15 text-[color:var(--success)]",
    danger: "bg-destructive/10 text-destructive",
    warning: "bg-[color:var(--warning)]/25 text-foreground",
    accent: "bg-accent/25 text-accent-foreground",
  }[tint];
  return (
    <div className="rounded-2xl bg-card p-3 shadow-card">
      <div className="flex items-center justify-between">
        <div className={`grid h-8 w-8 place-items-center rounded-xl ${tintBg}`}>{icon}</div>
      </div>
      <p className="mt-2 text-sm font-extrabold text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-2xl font-black text-foreground leading-tight">৳ {bn(amount)}</p>
      {sub && <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{sub}</p>}
    </div>
  );
}

function ComparisonBar({ receivable, payable, receivableLabel, payableLabel }: { receivable: number; payable: number; receivableLabel: string; payableLabel: string }) {
  const total = Math.max(1, receivable + payable);
  const rPct = (receivable / total) * 100;
  const pPct = 100 - rPct;
  return (
    <div className="rounded-2xl bg-card p-3 shadow-card">
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="bg-[color:var(--success)] transition-all"
          style={{ width: `${rPct}%` }}
        />
        <div className="bg-destructive transition-all" style={{ width: `${pPct}%` }} />
      </div>
      <div className="mt-2 flex justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[color:var(--success)]" />
            <span className="text-sm font-extrabold text-muted-foreground">{receivableLabel}</span>
          </div>
          <p className="mt-1 text-lg font-black text-[color:var(--success)]">
            ৳ {bn(receivable)}
          </p>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
            <span className="text-sm font-extrabold text-muted-foreground">{payableLabel}</span>
          </div>
          <p className="mt-1 text-lg font-black text-destructive">৳ {bn(payable)}</p>
        </div>
      </div>
    </div>
  );
}
