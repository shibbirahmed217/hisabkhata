import { useMemo, useState } from "react";
import { ArrowLeft, Landmark, MoreVertical, Trash2, Pencil, Hash } from "lucide-react";
import { type Bank, bankBalance, bn, bnDate, now, uid, useDB } from "@/lib/store";
import { Confirm, Field, Input, PrimaryBtn, Sheet, Textarea, useToast, useDeleting, Segmented } from "@/components/ui-kit";
import { EmptyState, FAB, Header, SummaryCard } from "./TransactionsScreen";
import { useT } from "@/lib/i18n";

export default function BankScreen() {
  const { db, update } = useDB();
  const [openNew, setOpenNew] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const toast = useToast();
  const del = useDeleting();
  const t = useT();

  const totals = useMemo(() => {
    let dep = 0, wd = 0;
    for (const b of db.banks) {
      const bal = bankBalance(b);
      dep += bal.totalDeposit;
      wd += bal.totalWithdraw;
    }
    return { dep, wd };
  }, [db.banks]);

  const activeBank = active ? db.banks.find((b) => b.id === active) ?? null : null;

  if (activeBank) {
    return (
      <BankDetail
        bank={activeBank}
        onBack={() => setActive(null)}
        onChange={(fn) =>
          update((d) => ({ ...d, banks: d.banks.map((b) => (b.id === activeBank.id ? fn(b) : b)) }))
        }
        onDelete={() => {
          del.run(() => {
            update((d) => ({ ...d, banks: d.banks.filter((b) => b.id !== activeBank.id) }));
            setActive(null);
            toast.show(t("bank_deleted_toast"));
          });
        }}
        toastNode={<>{toast.node}{del.overlay}</>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 pb-32 pt-4">
      <Header title={t("nav_bank")} subtitle={t("bank_subtitle")} />
      <div className="grid grid-cols-2 gap-3">
        <SummaryCard label={t("bank_total_deposit")} amount={totals.dep} tone="success" />
        <SummaryCard label={t("bank_total_withdraw")} amount={totals.wd} tone="danger" />
      </div>

      <div className="flex flex-col gap-2">
        {db.banks.length === 0 ? (
          <EmptyState icon={<Landmark className="h-8 w-8" />} title={t("bank_empty_title")} hint={t("bank_empty_hint")} />
        ) : (
          db.banks.map((b) => {
            const bal = bankBalance(b);
            return (
              <button key={b.id} onClick={() => setActive(b.id)} className="flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card active:scale-[0.99] transition text-left">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl gradient-accent text-accent-foreground">
                  <Landmark className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">{b.name}</p>
                  {b.accountNumber ? (
                    <p className="truncate text-[11px] text-muted-foreground flex items-center gap-1">
                      <Hash className="h-3 w-3" /> {b.accountNumber}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">{t("bank_entries_prefix")}: {bn(b.entries.length)}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-muted-foreground">{t("bank_balance_label")}</p>
                  <p className="text-sm font-extrabold text-foreground">৳ {bn(bal.balance)}</p>
                </div>
              </button>
            );
          })
        )}
      </div>

      <FAB onClick={() => setOpenNew(true)} />

      <Sheet open={openNew} onClose={() => setOpenNew(false)} title={t("new_bank")}>
        <BankForm
          onSave={(d) => {
            update((db) => ({
              ...db,
              banks: [...db.banks, { id: uid(), name: d.name, accountNumber: d.accountNumber, opening: d.opening, entries: [], createdAt: now() }],
            }));
            setOpenNew(false);
            toast.show(t("bank_added_toast"));
          }}
        />
      </Sheet>
      {toast.node}
    </div>
  );
}

function BankForm({
  initial,
  onSave,
  submitLabel,
}: {
  initial?: { name: string; accountNumber?: string; opening: number };
  onSave: (d: { name: string; accountNumber: string; opening: number }) => void;
  submitLabel?: string;
}) {
  const t = useT();
  const [name, setName] = useState(initial?.name ?? "");
  const [accountNumber, setAccountNumber] = useState(initial?.accountNumber ?? "");
  const [opening, setOpening] = useState(initial ? String(initial.opening) : "");
  return (
    <div className="flex flex-col gap-3">
      <Field label={t("bank_name_required")}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("bank_name_placeholder")} />
      </Field>
      <Field label={t("account_number")}>
        <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} inputMode="numeric" placeholder={t("bank_account_placeholder")} />
      </Field>
      {!initial && (
        <Field label={t("opening_balance")}>
          <Input value={opening} onChange={(e) => setOpening(e.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
      )}
      <PrimaryBtn
        disabled={!name.trim()}
        onClick={() => onSave({ name: name.trim(), accountNumber: accountNumber.trim(), opening: Number(opening) || 0 })}
      >
        {submitLabel ?? t("save")}
      </PrimaryBtn>
    </div>
  );
}

function BankDetail({
  bank, onBack, onChange, onDelete, toastNode,
}: {
  bank: Bank;
  onBack: () => void;
  onChange: (fn: (b: Bank) => Bank) => void;
  onDelete: () => void;
  toastNode: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState<null | "deposit" | "withdraw">(null);
  const [menu, setMenu] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const bal = bankBalance(bank);

  return (
    <div className="flex flex-col gap-4 px-4 pb-32 pt-4">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="grid h-10 w-10 place-items-center rounded-full bg-card shadow-card">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-extrabold text-foreground">{bank.name}</h2>
        <div className="relative">
          <button onClick={() => setMenu((v) => !v)} className="grid h-10 w-10 place-items-center rounded-full bg-card shadow-card">
            <MoreVertical className="h-5 w-5" />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-12 z-40 w-44 overflow-hidden rounded-xl border border-border bg-popover shadow-elevated">
                <button onClick={() => { setMenu(false); setEditOpen(true); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-secondary">
                  <Pencil className="h-4 w-4" /> {t("bank_edit_action")}
                </button>
                <button onClick={() => { setMenu(false); setConfirm(true); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-destructive hover:bg-destructive/10">
                  <Trash2 className="h-4 w-4" /> {t("delete")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="rounded-2xl gradient-accent p-5 text-accent-foreground shadow-elevated">
        <p className="text-xs opacity-80">{t("bank_current_balance")}</p>
        <p className="mt-1 text-3xl font-extrabold">৳ {bn(bal.balance)}</p>
        {bank.accountNumber && (
          <p className="mt-1 flex items-center gap-1 text-[11px] opacity-90">
            <Hash className="h-3 w-3" /> {bank.accountNumber}
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-white/30 p-2.5">
            <p className="opacity-80">{t("bank_total_deposit")}</p>
            <p className="text-base font-bold">৳ {bn(bal.totalDeposit)}</p>
          </div>
          <div className="rounded-xl bg-white/30 p-2.5">
            <p className="opacity-80">{t("bank_total_withdraw")}</p>
            <p className="text-base font-bold">৳ {bn(bal.totalWithdraw)}</p>
          </div>
        </div>
      </div>

      <Segmented
        value={"none" as "deposit" | "withdraw" | "none"}
        onChange={(v) => v !== "none" && setOpen(v)}
        options={[
          { v: "deposit", l: t("bank_deposit_action"), tone: "success" },
          { v: "withdraw", l: t("bank_withdraw_action"), tone: "danger" },
        ]}
      />

      <div>
        <h3 className="mb-2 text-sm font-bold text-foreground">{t("ledger")}</h3>
        {bank.entries.length === 0 ? (
          <EmptyState icon={<Landmark className="h-7 w-7" />} title={t("bank_no_entries")} />
        ) : (
          <div className="flex flex-col gap-2">
            {[...bank.entries].sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => (
              <div key={e.id} className={`flex items-center justify-between rounded-xl p-3 shadow-card border ${e.type === "deposit" ? "bg-[color:var(--success)]/5 border-[color:var(--success)]/20" : "bg-destructive/5 border-destructive/20"}`}>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">{e.description || (e.type === "deposit" ? t("bank_deposit_short") : t("bank_withdraw_short"))}</p>
                  <p className="text-[10px] text-muted-foreground">{bnDate(e.date)}</p>
                </div>
                <p className={`text-sm font-bold ${e.type === "deposit" ? "text-[color:var(--success)]" : "text-destructive"}`}>
                  {e.type === "deposit" ? "+" : "−"} ৳ {bn(e.amount)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open === "deposit" ? t("bank_deposit_amount_title") : t("bank_withdraw_amount_title")}>
        <BankTxForm onSave={(amount, desc) => {
          onChange((b) => ({ ...b, entries: [...b.entries, { id: uid(), type: open!, amount, description: desc, date: now() }] }));
          setOpen(null);
        }} />
      </Sheet>
      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title={t("bank_edit_title")}>
        <BankForm
          initial={{ name: bank.name, accountNumber: bank.accountNumber, opening: bank.opening }}
          submitLabel={t("update")}
          onSave={(d) => {
            onChange((b) => ({ ...b, name: d.name, accountNumber: d.accountNumber }));
            setEditOpen(false);
          }}
        />
      </Sheet>
      <Confirm open={confirm} message={`"${bank.name}" ${t("bank_delete_confirm_prefix")}`} onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); onDelete(); }} />
      {toastNode}
    </div>
  );
}

function BankTxForm({ onSave }: { onSave: (amount: number, desc: string) => void }) {
  const t = useT();
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <Field label={t("description")}>
        <Textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t("description")} />
      </Field>
      <Field label={t("bank_amount_decimal")}>
        <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" />
      </Field>
      <PrimaryBtn disabled={!Number(amount)} onClick={() => onSave(Number(amount), desc.trim())}>
        {t("save")}
      </PrimaryBtn>
    </div>
  );
}
