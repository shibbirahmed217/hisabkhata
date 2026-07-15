import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, BookOpen, ChevronRight, ContactRound, Download, MoreVertical,
  Pencil, Phone, Plus, RefreshCw, Search, Share2, Trash2, Users, Wallet, X, Filter,
  Image as ImageIcon, Paperclip, MapPin,
} from "lucide-react";
import { toPng, toJpeg } from "html-to-image";
import jsPDF from "jspdf";

import {
  type Party, type TxEntry, bn, bnDate, now, partyBalance, uid, useDB,
} from "@/lib/store";
import { useSettings } from "@/lib/settings";
import {
  Confirm, Field, Input, PrimaryBtn, Sheet, Textarea, useToast, useDeleting, Segmented,
} from "@/components/ui-kit";

/** Pull-to-refresh hook: attaches to window; triggers `onRefresh` when user drags down >70px from top. */
function usePullToRefresh(onRefresh: () => void | Promise<void>) {
  const [pulling, setPulling] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 4) { startY.current = null; return; }
      startY.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current == null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy > 0) setPulling(Math.min(dy, 110));
    };
    const onEnd = async () => {
      if (startY.current == null) return;
      const dy = pulling;
      startY.current = null;
      setPulling(0);
      if (dy > 70 && !refreshing) {
        setRefreshing(true);
        try { await onRefresh(); } finally { setTimeout(() => setRefreshing(false), 400); }
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [pulling, refreshing, onRefresh]);
  return { pulling, refreshing };
}

type Kind = "customer" | "supplier";
type Sort = "recent" | "new" | "old" | "az";

export default function TransactionsScreen() {
  const { db, update, refresh } = useDB();
  const [kind, setKind] = useState<Kind>("customer");
  const [openNew, setOpenNew] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [activeId, setActiveId] = useState<string | null>(null);
  const toast = useToast();
  const del = useDeleting();
  const { pulling, refreshing } = usePullToRefresh(async () => {
    await refresh();
    toast.show("রিফ্রেশ হয়েছে ✓");
  });

  const list = useMemo(() => {
    const filtered = db.parties
      .filter((p) => p.kind === kind)
      .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
    const lastActivity = (p: Party) => {
      const t = p.updatedAt || p.entries.reduce((m, e) => (e.date > m ? e.date : m), p.createdAt);
      return t;
    };
    switch (sort) {
      case "recent": return [...filtered].sort((a, b) => (lastActivity(a) < lastActivity(b) ? 1 : -1));
      case "new": return [...filtered].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      case "old": return [...filtered].sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1));
      case "az": return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }
  }, [db.parties, kind, search, sort]);

  const totals = useMemo(() => {
    let due = 0, received = 0, credit = 0;
    for (const p of db.parties.filter((p) => p.kind === kind)) {
      const b = partyBalance(p);
      due += Math.max(0, b.due);
      received += b.totalReceived;
      credit += b.totalCredit;
    }
    return { due, received, credit };
  }, [db.parties, kind]);

  const active = activeId ? db.parties.find((p) => p.id === activeId) ?? null : null;

  const downloadPDF = async () => {
    if (list.length === 0) { toast.show("তালিকা খালি"); return; }
    const ok = window.confirm("আপনি কি পিডিএফ ডাউনলোড করতে চান?");
    if (!ok) return;
    try { await generatePartiesPDF(list, kind); toast.show("পিডিএফ ডাউনলোড হয়েছে ✓"); }
    catch (e) { console.error(e); alert("পিডিএফ তৈরি ব্যর্থ হয়েছে"); }
  };

  if (active) {
    return (
      <PartyDetail
        party={active}
        onBack={() => setActiveId(null)}
        onChange={(updater) =>
          update((d) => ({
            ...d,
            parties: d.parties.map((p) => (p.id === active.id ? { ...updater(p), updatedAt: now() } : p)),
          }))
        }
        onDelete={() => {
          del.run(() => {
            update((d) => ({ ...d, parties: d.parties.filter((p) => p.id !== active.id) }));
            setActiveId(null);
            toast.show("ডিলিট করা হয়েছে ✓");
          });
        }}
        toastNode={<>{toast.node}{del.overlay}</>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 pb-32 pt-4">
      {(pulling > 0 || refreshing) && (
        <div
          className="pointer-events-none fixed left-1/2 top-2 z-50 -translate-x-1/2 rounded-full bg-primary/95 px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-elevated transition"
          style={{ opacity: refreshing ? 1 : Math.min(1, pulling / 70) }}
        >
          <RefreshCw className={`inline h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span className="ml-1.5">{refreshing ? "রিফ্রেশ হচ্ছে..." : "টান দিন..."}</span>
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <Header title="লেনদেন" subtitle={kind === "customer" ? "গ্রাহক হিসাব" : "সরবরাহকারী হিসাব"} />
        <div className="flex items-center gap-2">
          <button
            onClick={async () => { await refresh(); toast.show("রিফ্রেশ হয়েছে ✓"); }}
            className="grid h-11 w-11 place-items-center rounded-2xl bg-card border border-border text-foreground shadow-card active:scale-95"
            aria-label="রিফ্রেশ"
            title="রিফ্রেশ / জাম ছাড়ান"
          >
            <RefreshCw className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={downloadPDF}
            className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-elevated active:scale-95"
            aria-label="PDF ডাউনলোড"
            title="বাকির খাতা PDF"
          >
            <Download className="h-5 w-5" />
          </button>
        </div>
      </div>


      {kind === "customer" ? (
        <div className="grid grid-cols-2 gap-3">
          <SummaryCard label="মোট পাওনা" amount={totals.due} tone="danger" />
          <SummaryCard label="প্রাপ্ত জমা" amount={totals.received} tone="success" />
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <SummaryCard label="মোট টাকা" amount={totals.credit} tone="warning" />
          <SummaryCard label="মোট জমা" amount={totals.received} tone="success" />
          <SummaryCard label="মোট বাকি" amount={totals.due} tone="danger" />
        </div>
      )}

      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { v: "customer", l: "গ্রাহক (ক্রেতা)" },
          { v: "supplier", l: "সরবরাহকারী" },
        ]}
      />

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম খুঁজুন..."
            className="w-full rounded-xl border border-input bg-card pl-9 pr-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/20"
          />
        </div>
        <div className="relative">
          <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="rounded-xl border border-input bg-card pl-8 pr-2 py-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/20"
            aria-label="সাজান"
          >
            <option value="recent">সাম্প্রতিক</option>
            <option value="new">নতুন প্রথমে</option>
            <option value="old">পুরাতন প্রথমে</option>
            <option value="az">নাম (A-Z)</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {list.length === 0 ? (
          <EmptyState icon={<Users className="h-8 w-8" />} title="কোনো হিসাব নেই" hint="+ বাটনে চাপ দিয়ে নতুন যোগ করুন" />
        ) : (
          list.map((p) => {
            const b = partyBalance(p);
            return (
              <button
                key={p.id}
                onClick={() => setActiveId(p.id)}
                className="flex items-center gap-3 rounded-2xl bg-card p-3.5 shadow-card active:scale-[0.99] transition text-left"
              >
                {p.image ? (
                  <img src={p.image} alt={p.name} className="h-11 w-11 shrink-0 rounded-full object-cover border border-border" />
                ) : (
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full gradient-primary text-sm font-bold text-primary-foreground">
                    {p.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">{p.name}</p>
                  {p.mobile && <p className="truncate text-xs text-muted-foreground">{p.mobile}</p>}
                </div>
                <div className="text-right">
                  <p className={`text-sm font-bold ${b.due > 0 ? "text-destructive" : b.due < 0 ? "text-[color:var(--success)]" : "text-muted-foreground"}`}>
                    ৳ {bn(Math.abs(b.due))}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{b.due > 0 ? "পাওনা" : b.due < 0 ? "অগ্রিম" : "শূন্য"}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            );
          })
        )}
      </div>

      <FAB onClick={() => setOpenNew(true)} />

      <Sheet open={openNew} onClose={() => setOpenNew(false)} title={kind === "customer" ? "নতুন গ্রাহক" : "নতুন সরবরাহকারী"}>
        <PartyForm
          kind={kind}
          onSave={(data) => {
            const entries: TxEntry[] = [];
            if (data.initialAmount > 0) {
              entries.push({
                id: uid(),
                type: data.initialType,
                amount: data.initialAmount,
                description: data.description || (data.initialType === "credit" ? "প্রাথমিক বাকি" : "প্রাথমিক জমা"),
                date: now(),
              });
            }
            update((d) => ({
              ...d,
              parties: [
                {
                  id: uid(), kind, name: data.name, mobile: data.mobile, address: data.address,
                  createdAt: now(), updatedAt: now(), entries, image: data.image,
                },
                ...d.parties,
              ],
            }));
            setOpenNew(false);
            toast.show("যোগ করা হয়েছে ✓");
          }}
        />
      </Sheet>
      {toast.node}
      {del.overlay}
    </div>
  );
}

function PartyForm({
  initial, kind, onSave, submitLabel = "সংরক্ষণ করুন",
}: {
  initial?: { name: string; mobile: string; address: string; image?: string };
  kind: Kind;
  onSave: (d: {
    name: string; mobile: string; address: string; image?: string;
    initialAmount: number; initialType: "credit" | "debit"; description: string;
  }) => void;
  submitLabel?: string;
}) {
  const { settings } = useSettings();
  const [name, setName] = useState(initial?.name ?? "");
  const [mobile, setMobile] = useState(initial?.mobile ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [image, setImage] = useState<string | undefined>(initial?.image);
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState<"credit" | "debit">("credit");

  const onFile = (f: File | undefined) => {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => setImage(String(rd.result));
    rd.readAsDataURL(f);
  };
  const showImageField = settings.customerImages !== false;
  const nameLabel = kind === "customer" ? "গ্রাহকের নাম *" : "সরবরাহকারীর নাম *";
  const imageLabel = kind === "customer" ? "গ্রাহকের ছবি" : "সরবরাহকারীর ছবি";

  return (
    <div className="flex flex-col gap-3">
      <Field label={nameLabel}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="নাম লিখুন" />
      </Field>
      <Field label="মোবাইল নাম্বার">
        <Input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" />
        <button
          type="button"
          onClick={() => pickFromContacts((n) => setName((v) => v || n), setMobile)}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-secondary py-2 text-xs font-bold text-secondary-foreground active:scale-[0.98]"
        >
          <ContactRound className="h-4 w-4" /> কন্টাক্ট থেকে নম্বর নিন
        </button>
      </Field>
      <Field label="ঠিকানা">
        <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="ঠিকানা" />
      </Field>

      {showImageField && (
        <Field label={`${imageLabel} (ঐচ্ছিক)`}>
          <div className="flex items-center gap-3">
            {image ? (
              <img src={image} alt="preview" className="h-14 w-14 rounded-xl object-cover border border-border" />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-xl bg-muted text-muted-foreground border border-border">
                <Users className="h-5 w-5" />
              </div>
            )}
            <label className="flex-1 cursor-pointer rounded-xl bg-primary/10 px-3 py-2.5 text-center text-xs font-black text-primary active:scale-95">
              ছবি নির্বাচন করুন
              <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {image && (
              <button type="button" onClick={() => setImage(undefined)} className="rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-black text-destructive active:scale-95">
                মুছুন
              </button>
            )}
          </div>
        </Field>
      )}

      {!initial && (
        <div className="mt-2 rounded-xl border border-dashed border-border p-3">
          <p className="mb-2 text-xs font-bold text-muted-foreground">প্রাথমিক লেনদেন (ঐচ্ছিক)</p>
          <Segmented
            value={type}
            onChange={setType}
            options={[
              { v: "credit", l: kind === "supplier" ? "বাকি আনলাম" : "বাকি দিলাম", tone: "danger" },
              { v: "debit", l: kind === "supplier" ? "জমা দিলাম" : "জমা পেলাম", tone: "success" },
            ]}
          />
          <div className="h-3" />
          <Field label="বিবরণ">
            <Textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="বিবরণ লিখুন" />
          </Field>
          <div className="h-3" />
          <Field label="টাকার পরিমাণ (দশমিকসহ)">
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" inputMode="decimal" />
          </Field>
        </div>
      )}

      <PrimaryBtn
        disabled={!name.trim()}
        onClick={() => onSave({
          name: name.trim(), mobile: mobile.trim(), address: address.trim(), image,
          initialAmount: Number(amount) || 0, initialType: type, description: desc.trim(),
        })}
      >
        {submitLabel}
      </PrimaryBtn>
    </div>
  );
}

function PartyDetail({
  party, onBack, onChange, onDelete, toastNode,
}: {
  party: Party;
  onBack: () => void;
  onChange: (fn: (p: Party) => Party) => void;
  onDelete: () => void;
  toastNode: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [txOpen, setTxOpen] = useState<null | "credit" | "debit">(null);
  const [memoOpen, setMemoOpen] = useState(false);
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const b = partyBalance(party);

  const sortedEntries = useMemo(
    () => [...party.entries].sort((a, b) => (a.date < b.date ? -1 : 1)),
    [party.entries]
  );
  // Running balance (chronological)
  const rows = useMemo(() => {
    let running = 0;
    return sortedEntries.map((e) => {
      running += e.type === "credit" ? e.amount : -e.amount;
      return { entry: e, running };
    });
  }, [sortedEntries]);

  const shareText = () => {
    const lines: string[] = [];
    lines.push(`📒 ${party.name} — হিসাব সারাংশ`);
    if (party.mobile) lines.push(`📱 ${party.mobile}`);
    if (party.address) lines.push(`📍 ${party.address}`);
    lines.push("");
    for (const { entry, running } of rows) {
      const sign = entry.type === "credit" ? "দিলাম" : "পেলাম";
      lines.push(`${bnDate(entry.date)} • ${entry.description || sign} • ${sign}: ৳${bn(entry.amount)} • জের: ৳${bn(running)}`);
    }
    lines.push("");
    lines.push(`মোট বাকি: ৳${bn(Math.max(0, b.due))}`);
    const text = lines.join("\n");
    const nav = navigator as Navigator & { share?: (d: { text?: string; title?: string }) => Promise<void> };
    if (nav.share) nav.share({ title: `${party.name} হিসাব`, text }).catch(() => copy(text));
    else copy(text);
  };
  const copy = (t: string) => {
    navigator.clipboard?.writeText(t);
    alert("হিসাব কপি হয়েছে");
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-32 pt-4">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="grid h-10 w-10 place-items-center rounded-full bg-card shadow-card">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-extrabold text-foreground truncate">{party.name}</h2>
        <div className="relative">
          <button onClick={() => setMenu((v) => !v)} className="grid h-10 w-10 place-items-center rounded-full bg-card shadow-card">
            <MoreVertical className="h-5 w-5" />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-12 z-40 w-44 overflow-hidden rounded-xl border border-border bg-popover shadow-elevated">
                <button onClick={() => { setMenu(false); setEditOpen(true); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-secondary">
                  <Pencil className="h-4 w-4" /> এডিট
                </button>
                <button onClick={() => { setMenu(false); shareText(); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-secondary">
                  <Share2 className="h-4 w-4" /> লেজার শেয়ার
                </button>
                <button onClick={() => { setMenu(false); setMemoOpen(true); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-secondary">
                  <BookOpen className="h-4 w-4" /> ক্যাশ মেমো
                </button>
                <button onClick={() => { setMenu(false); setConfirm(true); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-destructive hover:bg-destructive/10">
                  <Trash2 className="h-4 w-4" /> ডিলিট
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="rounded-2xl gradient-primary p-5 text-primary-foreground shadow-elevated">
        <p className="text-xs opacity-80">{party.kind === "supplier" ? "মোট বাকি" : "বর্তমান পাওনা"}</p>
        <p className="mt-1 text-3xl font-extrabold">৳ {bn(Math.abs(b.due))}</p>
        <p className="mt-1 text-[11px] opacity-80">
          {b.due > 0 ? (party.kind === "supplier" ? "আপনি তাদের দেবেন" : "তিনি আপনাকে দেবেন")
            : b.due < 0 ? (party.kind === "supplier" ? "অগ্রিম জমা আছে" : "আপনি তাকে দেবেন")
              : "হিসাব শূন্য"}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-white/15 p-2.5">
            <p className="opacity-80">{party.kind === "supplier" ? "মোট আনলাম" : "মোট দিলাম"}</p>
            <p className="text-base font-bold">৳ {bn(b.totalCredit)}</p>
          </div>
          <div className="rounded-xl bg-white/15 p-2.5">
            <p className="opacity-80">{party.kind === "supplier" ? "মোট দিলাম" : "মোট পেলাম"}</p>
            <p className="text-base font-bold">৳ {bn(b.totalReceived)}</p>
          </div>
        </div>
        {party.mobile && (
          <a href={`tel:${party.mobile}`} className="mt-3 flex items-center gap-2 text-xs opacity-90">
            <Phone className="h-3.5 w-3.5" /> {party.mobile}
          </a>
        )}
        {party.address && (
          <p className="mt-1 flex items-center gap-2 text-xs opacity-90">
            <MapPin className="h-3.5 w-3.5" /> {party.address}
          </p>
        )}
      </div>

      <Segmented
        value={"none" as "credit" | "debit" | "none"}
        onChange={(v) => v !== "none" && setTxOpen(v)}
        options={[
          { v: "credit", l: party.kind === "supplier" ? "+ বাকি আনলাম" : "+ বাকি দিলাম", tone: "danger" },
          { v: "debit", l: party.kind === "supplier" ? "+ জমা দিলাম" : "+ জমা পেলাম", tone: "success" },
        ]}
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setMemoOpen(true)}
          className="flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-xs font-extrabold text-primary-foreground shadow-elevated active:scale-[0.98]"
        >
          <BookOpen className="h-4 w-4" /> ক্যাশ মেমো
        </button>
        <button
          onClick={shareText}
          className="flex items-center justify-center gap-2 rounded-xl bg-accent py-3 text-xs font-extrabold text-accent-foreground shadow-elevated active:scale-[0.98]"
        >
          <Share2 className="h-4 w-4" /> লেজার শেয়ার
        </button>
      </div>

      <div id="ledger-section">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">লেনদেন হিস্ট্রি (চলতি জের সহ)</h3>
        </div>
        {party.entries.length === 0 ? (
          <EmptyState icon={<Wallet className="h-7 w-7" />} title="কোনো লেনদেন নেই" />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-border bg-muted/50 px-3 py-2 text-[10px] font-black uppercase tracking-wide text-muted-foreground">
              <span>বিবরণ</span>
              <span className="text-right w-16">দিলাম/পেলাম</span>
              <span className="text-right w-16">চলতি জের</span>
            </div>
            {[...rows].reverse().map(({ entry: e, running }) => {
              const isCredit = e.type === "credit";
              return (
                <div
                  key={e.id}
                  className={`grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-border px-3 py-2.5 last:border-b-0 ${
                    isCredit ? "bg-destructive/5" : "bg-[color:var(--success)]/5"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-foreground">
                        {e.description || (isCredit ? "বাকি" : "জমা")}
                      </p>
                      {e.attachment && (
                        <button onClick={() => setImgPreview(e.attachment!)} aria-label="রিসিট">
                          <Paperclip className="h-3 w-3 text-primary" />
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground">{bnDate(e.date)}</p>
                  </div>
                  <p className={`w-16 text-right text-xs font-black ${isCredit ? "text-destructive" : "text-[color:var(--success)]"}`}>
                    {isCredit ? "-" : "+"}৳{bn(e.amount)}
                  </p>
                  <p className={`w-16 text-right text-xs font-black ${running >= 0 ? "text-destructive" : "text-[color:var(--success)]"}`}>
                    ৳{bn(Math.abs(running))}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Sheet open={!!txOpen} onClose={() => setTxOpen(null)} title={
        txOpen === "credit"
          ? (party.kind === "supplier" ? "নতুন বাকি (আনলাম)" : "নতুন বাকি (দিলাম)")
          : (party.kind === "supplier" ? "জমা দিন (দিলাম)" : "জমা নিন (পেলাম)")
      }>
        <TxForm
          onSave={(amount, description, attachment) => {
            onChange((p) => ({
              ...p,
              entries: [...p.entries, { id: uid(), type: txOpen!, amount, description, date: now(), attachment }],
            }));
            setTxOpen(null);
          }}
        />
      </Sheet>

      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title="তথ্য এডিট">
        <PartyForm
          kind={party.kind}
          initial={{ name: party.name, mobile: party.mobile, address: party.address, image: party.image }}
          submitLabel="আপডেট"
          onSave={(d) => {
            onChange((p) => ({ ...p, name: d.name, mobile: d.mobile, address: d.address, image: d.image }));
            setEditOpen(false);
          }}
        />
      </Sheet>

      <Confirm open={confirm} message={`"${party.name}" এর সব হিসাব ডিলিট হবে। নিশ্চিত?`} onCancel={() => setConfirm(false)} onConfirm={onDelete} />
      {memoOpen && <CashMemoModal party={party} onClose={() => setMemoOpen(false)} />}
      {imgPreview && (
        <div className="fixed inset-0 z-[95] grid place-items-center bg-black/85 p-4" onClick={() => setImgPreview(null)}>
          <img src={imgPreview} alt="attachment" className="max-h-[90vh] max-w-full rounded-2xl object-contain shadow-elevated" />
        </div>
      )}
      {toastNode}
    </div>
  );
}

function TxForm({ onSave }: { onSave: (amount: number, desc: string, attachment?: string) => void }) {
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [attachment, setAttachment] = useState<string | undefined>(undefined);
  const onFile = (f: File | undefined) => {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => setAttachment(String(rd.result));
    rd.readAsDataURL(f);
  };
  return (
    <div className="flex flex-col gap-3">
      <Field label="বিবরণ">
        <Textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="বিবরণ" />
      </Field>
      <Field label="টাকার পরিমাণ (দশমিকসহ যেমন 3.80)">
        <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" inputMode="decimal" />
      </Field>
      <Field label="রিসিট / ছবি সংযুক্ত করুন (ঐচ্ছিক)">
        <div className="flex items-center gap-3">
          {attachment ? (
            <img src={attachment} alt="preview" className="h-14 w-14 rounded-xl object-cover border border-border" />
          ) : (
            <div className="grid h-14 w-14 place-items-center rounded-xl bg-muted text-muted-foreground border border-border">
              <ImageIcon className="h-5 w-5" />
            </div>
          )}
          <label className="flex-1 cursor-pointer rounded-xl bg-primary/10 px-3 py-2.5 text-center text-xs font-black text-primary active:scale-95">
            ছবি সংযুক্ত করুন
            <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {attachment && (
            <button type="button" onClick={() => setAttachment(undefined)} className="rounded-xl bg-destructive/10 px-3 py-2.5 text-xs font-black text-destructive">মুছুন</button>
          )}
        </div>
      </Field>
      <PrimaryBtn disabled={!Number(amount)} onClick={() => onSave(Number(amount), desc.trim(), attachment)}>
        সংরক্ষণ করুন
      </PrimaryBtn>
    </div>
  );
}

async function pickFromContacts(setName: (n: string) => void, setMobile: (t: string) => void) {
  const nav = navigator as Navigator & {
    contacts?: { select: (p: string[], o?: { multiple?: boolean }) => Promise<Array<{ name?: string[]; tel?: string[] }>> };
  };
  const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
  const manual = (r: string) => {
    const tel = window.prompt(`${r}\n\n📱 মোবাইল নাম্বার লিখুন:`, "");
    if (tel && tel.trim()) {
      setMobile(tel.trim());
      const nm = window.prompt("👤 নাম লিখুন (ঐচ্ছিক):", "");
      if (nm && nm.trim()) setName(nm.trim());
    }
  };
  if (inIframe) return manual("প্রিভিউ মোডে ফোনবুক অ্যাক্সেস সম্ভব না।");
  if (!nav.contacts?.select) return manual("এই ব্রাউজারে ফোনবুক সাপোর্ট নেই।");
  try {
    const res = await nav.contacts.select(["name", "tel"], { multiple: false });
    if (res && res[0]) {
      if (res[0].name?.[0]) setName(res[0].name[0]);
      if (res[0].tel?.[0]) setMobile(res[0].tel[0].replace(/\s+/g, ""));
    }
  } catch { manual("কন্টাক্ট অ্যাক্সেস পাওয়া যায়নি।"); }
}

const bnDigits = (s: string | number) => String(s).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

function CashMemoModal({ party, onClose }: { party: Party; onClose: () => void }) {
  const memoRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const b = partyBalance(party);
  const { settings } = useSettings();
  const SHOP_NAME = settings.shopName.trim() || "দোকানের নাম (Settings-এ সেট করুন)";
  const SHOP_OWNER = settings.ownerName.trim() ? `প্রোপাইটার: ${settings.ownerName.trim()}` : "";
  const SHOP_MOBILE = settings.ownerMobile.trim() ? `মোবাইল: ${settings.ownerMobile.trim()}` : "";
  const SHOP_FOOTER = settings.memoFooter;
  const d = new Date();
  const dateStr = bnDate(d.toISOString());
  const timeStr = bnDigits(`${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`);
  const dueLabel = party.kind === "supplier" ? "মোট দেনা (৳)" : "মোট পাওনা (৳)";

  const buildImage = async (): Promise<Blob | null> => {
    if (!memoRef.current) return null;
    const dataUrl = await toPng(memoRef.current, { pixelRatio: 2, cacheBust: true, backgroundColor: "#ffffff" });
    const res = await fetch(dataUrl);
    return await res.blob();
  };

  const handleShare = async () => {
    setBusy(true);
    try {
      const blob = await buildImage();
      if (!blob) return;
      const file = new File([blob], `cash-memo-${Date.now()}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { share?: (d: { files?: File[]; title?: string; text?: string }) => Promise<void>; canShare?: (d: { files?: File[] }) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: "ক্যাশ মেমো", text: SHOP_NAME });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
        URL.revokeObjectURL(url);
      }
    } finally { setBusy(false); }
  };
  const handleDownload = async () => {
    setBusy(true);
    try {
      const blob = await buildImage();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `memo-${party.name}-${Date.now()}.png`; a.click();
      URL.revokeObjectURL(url);
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-black/70 backdrop-blur-sm">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <p className="text-sm font-bold">ক্যাশ মেমো প্রিভিউ</p>
        <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-white/15" aria-label="বন্ধ">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div ref={memoRef} className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl" style={{ fontFamily: '"Hind Siliguri","Noto Sans Bengali",sans-serif', color: "#0f172a" }}>
          <div style={{ background: "linear-gradient(135deg,#eff6ff,#dbeafe)", padding: "20px 20px 16px", borderBottom: "3px double #1e3a8a", textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <BookOpen color="#1e3a8a" size={22} />
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, color: "#1e3a8a" }}>{settings.memoHeader}</span>
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 900, color: "#1e3a8a", lineHeight: 1.2, margin: "4px 0" }}>{SHOP_NAME}</h2>
            <p style={{ fontSize: 12, fontWeight: 600, color: "#1e40af", margin: 0 }}>{SHOP_OWNER}</p>
            <p style={{ fontSize: 12, fontWeight: 600, color: "#1e40af", margin: "2px 0 0" }}>{SHOP_MOBILE}</p>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 20px", background: "#fef9c3", fontSize: 12, fontWeight: 600, color: "#713f12" }}>
            <span>📅 {dateStr}</span>
            <span>⏰ {timeStr}</span>
          </div>
          <div style={{ padding: "14px 20px" }}>
            <div style={{ background: "#f1f5f9", borderRadius: 12, padding: "10px 14px", borderLeft: "4px solid #0ea5e9" }}>
              <p style={{ fontSize: 11, color: "#64748b", margin: 0, fontWeight: 600 }}>
                {party.kind === "customer" ? "গ্রাহকের নাম" : "সরবরাহকারীর নাম"}
              </p>
              <p style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: "2px 0 0" }}>{party.name}</p>
              {party.mobile && <p style={{ fontSize: 12, color: "#475569", margin: "4px 0 0", fontWeight: 600 }}>📱 {party.mobile}</p>}
              {party.address && <p style={{ fontSize: 12, color: "#475569", margin: "2px 0 0", fontWeight: 600 }}>📍 {party.address}</p>}
            </div>
          </div>
          <div style={{ padding: "0 20px 12px" }}>
            {[...party.entries].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8).map((e, i) => (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", marginTop: 8, borderRadius: 10, background: i % 2 === 0 ? "linear-gradient(90deg,#fee2e2,#fef2f2)" : "linear-gradient(90deg,#dcfce7,#f0fdf4)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <span style={{ fontSize: 16 }}>{e.type === "credit" ? "📒" : "💰"}</span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 700, color: "#0f172a", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 170 }}>
                      {e.description || (e.type === "credit" ? "বাকি" : "জমা")}
                    </p>
                    <p style={{ fontSize: 10, color: "#64748b", margin: 0, fontWeight: 600 }}>{bnDate(e.date)}</p>
                  </div>
                </div>
                <p style={{ fontSize: 14, fontWeight: 800, margin: 0, color: e.type === "credit" ? "#b91c1c" : "#15803d" }}>
                  {e.type === "credit" ? "+" : "−"} ৳ {bn(e.amount)}
                </p>
              </div>
            ))}
          </div>
          <div style={{ padding: "0 20px 16px" }}>
            <div style={{ borderRadius: 14, overflow: "hidden", background: "#1e3a8a", boxShadow: "0 0 0 2px #1e3a8a", display: "flex", flexDirection: "column", lineHeight: 0 }}>
              <SummaryRow label={dueLabel} amount={b.totalCredit} bg="#fee2e2" color="#991b1b" />
              <SummaryRow label="প্রাপ্ত জমা (৳)" amount={b.totalReceived} bg="#dcfce7" color="#166534" />
              <SummaryRow label="বর্তমান বাকি (৳)" amount={Math.max(0, b.due)} bg="#1e3a8a" color="#ffffff" bold />
            </div>
          </div>
          {SHOP_FOOTER && (
            <div style={{ padding: "10px 16px 16px", textAlign: "center", background: "#f8fafc", borderTop: "1px dashed #cbd5e1", fontSize: 11, fontWeight: 700, color: "#334155" }}>
              {SHOP_FOOTER}
            </div>
          )}
        </div>

        <div className="mx-auto mt-4 flex max-w-sm gap-2">
          <button onClick={handleShare} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl gradient-primary py-3 text-sm font-bold text-primary-foreground shadow-elevated active:scale-[0.98] disabled:opacity-60">
            <Share2 className="h-4 w-4" /> WhatsApp / IMO
          </button>
          <button onClick={handleDownload} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-bold text-slate-900 shadow-elevated active:scale-[0.98] disabled:opacity-60">
            <Download className="h-4 w-4" /> ছবি ডাউনলোড
          </button>
        </div>
      </div>
    </div>
  );
}

function SummaryRow({ label, amount, bg, color, bold }: { label: string; amount: number; bg: string; color: string; bold?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", background: bg, color, lineHeight: 1.2 }}>
      <span style={{ fontSize: bold ? 15 : 13, fontWeight: bold ? 900 : 700 }}>{label}</span>
      <span style={{ fontSize: bold ? 18 : 15, fontWeight: 900 }}>৳ {bn(amount)}</span>
    </div>
  );
}

/* ---------- PDF (Bengali-safe: render as image, then embed) ---------- */
async function generatePartiesPDF(list: Party[], kind: Kind) {
  const title = kind === "customer" ? "বাকির খাতা — গ্রাহক" : "বাকির খাতা — সরবরাহকারী";
  const total = list.reduce((s, p) => s + Math.max(0, partyBalance(p).due), 0);
  const dateStr = new Date().toLocaleString("en-GB");

  const container = document.createElement("div");
  // Render fully visible but offscreen — Chrome/Android skips paint for opacity:0 nodes,
  // which caused html-to-image to capture a blank canvas on mobile.
  container.style.cssText =
    'position:fixed;left:-20000px;top:0;width:794px;padding:32px;background:#ffffff;color:#0f172a;font-family:"Kalpurush","Noto Sans Bengali","Noto Serif Bengali","SolaimanLipi",system-ui,sans-serif;';
  const rowsHtml = list.map((p, i) => {
    const b = partyBalance(p);
    return `<tr style="background:${i % 2 ? '#f8fafc' : '#ffffff'}">
      <td style="padding:8px;border:1px solid #e2e8f0;text-align:center;font-weight:700">${bn(i + 1)}</td>
      <td style="padding:8px;border:1px solid #e2e8f0">
        <div style="font-weight:800">${escapeHtml(p.name)}</div>
        <div style="font-size:11px;color:#475569">${escapeHtml(p.address || "-")}</div>
      </td>
      <td style="padding:8px;border:1px solid #e2e8f0;font-size:12px">${escapeHtml(p.mobile || "-")}</td>
      <td style="padding:8px;border:1px solid #e2e8f0;font-size:12px">${bnDate(p.createdAt)}</td>
      <td style="padding:8px;border:1px solid #e2e8f0;text-align:right;font-weight:900;color:#b91c1c">৳ ${bn(Math.abs(b.due))}</td>
    </tr>`;
  }).join("");

  container.innerHTML = `
    <div style="text-align:center;border-bottom:3px double #1e3a8a;padding-bottom:12px;margin-bottom:16px">
      <div style="font-size:12px;letter-spacing:3px;color:#1e3a8a;font-weight:700">BAKIR KHATA</div>
      <h1 style="font-size:26px;color:#1e3a8a;margin:6px 0;font-weight:900">${title}</h1>
      <div style="font-size:12px;color:#475569">${dateStr}</div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead>
        <tr style="background:#1e3a8a;color:#fff">
          <th style="padding:10px;border:1px solid #1e3a8a;width:40px">ক্র:</th>
          <th style="padding:10px;border:1px solid #1e3a8a;text-align:left">গ্রাহকের বিবরণ</th>
          <th style="padding:10px;border:1px solid #1e3a8a;text-align:left">মোবাইল</th>
          <th style="padding:10px;border:1px solid #1e3a8a;text-align:left">তারিখ</th>
          <th style="padding:10px;border:1px solid #1e3a8a;text-align:right">বাকি</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr style="background:#fef3c7">
          <td colspan="4" style="padding:12px;border:1px solid #e2e8f0;text-align:right;font-weight:900;font-size:14px">মোট বকেয়া</td>
          <td style="padding:12px;border:1px solid #e2e8f0;text-align:right;font-weight:900;color:#b91c1c;font-size:15px">৳ ${bn(total)}</td>
        </tr>
      </tfoot>
    </table>`;

  document.body.appendChild(container);
  try {
    // Wait for webfonts (Kalpurush/Noto) so Bengali glyphs are ready before rasterizing.
    type FontFaceSetLike = { ready?: Promise<unknown> };
    const fs = (document as unknown as { fonts?: FontFaceSetLike }).fonts;
    if (fs?.ready) { try { await fs.ready; } catch { /* ignore */ } }
    // Two rAFs ensure layout+paint before capture.
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    await new Promise((r) => setTimeout(r, 120));

    // JPEG @ quality 0.7 → typically 50–150 KB vs 3–5 MB PNG, and renders
    // reliably on Android Chrome where large base64 PNGs sometimes show blank.
    // Long lists (many parties) make the offscreen container very tall; most
    // mobile browsers silently produce a BLANK canvas once pixelRatio × height
    // crosses roughly 14,000–16,000px, which is what caused occasional blank
    // PDFs. Scale pixelRatio down for tall lists to stay under that ceiling,
    // and retry once at pixelRatio 1 if the first capture still comes back empty.
    const rectHeight = container.getBoundingClientRect().height || container.scrollHeight;
    const safePixelRatio = Math.max(1, Math.min(1.5, 14000 / Math.max(rectHeight, 1)));
    const captureOnce = (pixelRatio: number) =>
      toJpeg(container, { pixelRatio, quality: 0.72, cacheBust: true, backgroundColor: "#ffffff" });

    let dataUrl = await captureOnce(safePixelRatio);
    if (!dataUrl || dataUrl.length < 1000) {
      dataUrl = await captureOnce(1);
    }
    if (!dataUrl || dataUrl.length < 1000) throw new Error("রেন্ডার ফাঁকা — তালিকাটি ছোট করে আবার চেষ্টা করুন");

    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("ছবি লোড ব্যর্থ"));
    });

    const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 24;
    const contentW = pageW - margin * 2;
    const contentH = pageH - margin * 2;
    // px→pt scale so the image always fills the page width.
    const scale = contentW / img.width;
    // How many source pixels (image rows) fit in one page's height at that scale.
    const sliceHeightPx = Math.floor(contentH / scale);

    if (img.height <= sliceHeightPx) {
      // Fits on a single page — draw as-is (previous behaviour).
      const h = img.height * scale;
      doc.addImage(dataUrl, "JPEG", margin, margin, contentW, h, undefined, "FAST");
    } else {
      // Long list: slice the tall capture into page-sized chunks so every
      // row stays full-size and readable instead of being shrunk onto one page.
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("ক্যানভাস তৈরি ব্যর্থ");
      let y = 0;
      let page = 0;
      while (y < img.height) {
        const sliceH = Math.min(sliceHeightPx, img.height - y);
        canvas.width = img.width;
        canvas.height = sliceH;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, y, img.width, sliceH, 0, 0, img.width, sliceH);
        const sliceUrl = canvas.toDataURL("image/jpeg", 0.72);
        if (page > 0) doc.addPage();
        doc.addImage(sliceUrl, "JPEG", margin, margin, contentW, sliceH * scale, undefined, "FAST");
        y += sliceH;
        page += 1;
      }
    }
    doc.save(`bakir-khata-${Date.now()}.pdf`);
  } finally {
    container.remove();
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/* ---------- Shared UI exports ---------- */
export function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h1 className="text-2xl font-extrabold text-foreground">{title}</h1>
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
export function SummaryCard({ label, amount, tone = "primary", suffix = "৳" }: { label: string; amount: number; tone?: "primary" | "success" | "danger" | "warning" | "accent"; suffix?: string }) {
  const toneClass = {
    primary: "gradient-primary text-primary-foreground",
    success: "bg-card text-foreground border border-[color:var(--success)]/30",
    danger: "bg-card text-foreground border border-destructive/30",
    warning: "gradient-warning text-foreground",
    accent: "gradient-accent text-accent-foreground",
  }[tone];
  const amountClass = { primary: "", success: "text-[color:var(--success)]", danger: "text-destructive", warning: "", accent: "" }[tone];
  return (
    <div className={`rounded-2xl p-3.5 shadow-card ${toneClass}`}>
      <p className="text-[11px] font-semibold opacity-80">{label}</p>
      <p className={`mt-1 text-lg font-extrabold ${amountClass}`}>{suffix} {bn(amount)}</p>
    </div>
  );
}
export function FAB({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="fixed bottom-24 right-5 z-30 grid h-14 w-14 place-items-center rounded-full gradient-primary text-primary-foreground shadow-elevated active:scale-95" aria-label="যোগ করুন">
      <Plus className="h-6 w-6" strokeWidth={2.5} />
    </button>
  );
}
export function EmptyState({ icon, title, hint }: { icon: React.ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-4 py-10 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-full bg-muted text-muted-foreground">{icon}</div>
      <p className="mt-3 text-sm font-semibold text-foreground">{title}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
