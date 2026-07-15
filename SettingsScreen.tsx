import { useMemo, useRef, useState } from "react";
import {
  BarChart3, Store, Printer, ShieldCheck, Database, Image as ImageIcon,
  Bluetooth, Lock, Type, Languages, Download, Trash2, FileText, Calendar,
  User, Phone, Upload, ChevronDown, Sun, Moon, Camera, Cloud, LogOut, KeyRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { useSettings, type Lang, type UISize, type Theme } from "@/lib/settings";
import { bn, useDB } from "@/lib/store";

export default function SettingsScreen() {
  const { settings, patch } = useSettings();
  const { db, update } = useDB();
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const nowD = new Date();
  const weekStart = new Date(nowD.getTime() - 6 * 24 * 60 * 60 * 1000); weekStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(nowD.getFullYear(), nowD.getMonth(), 1);
  const [rangeStart, setRangeStart] = useState<string>(monthStart.toISOString().slice(0, 10));
  const [rangeEnd, setRangeEnd] = useState<string>(nowD.toISOString().slice(0, 10));

  const calcReport = (from: Date, to: Date) => {
    let sales = 0, cash = 0, purchase = 0;
    for (const p of db.parties) {
      for (const e of p.entries) {
        const d = new Date(e.date);
        if (d < from || d > to) continue;
        if (p.kind === "customer") { if (e.type === "credit") sales += e.amount; else cash += e.amount; }
        else if (e.type === "credit") purchase += e.amount;
      }
    }
    for (const bk of db.banks) for (const e of bk.entries) {
      const d = new Date(e.date);
      if (d < from || d > to) continue;
      if (e.type === "deposit") cash += e.amount;
    }
    return { sales, cash, due: sales - cash, profit: sales - purchase };
  };

  const weekly = useMemo(() => calcReport(weekStart, nowD), [db]); // eslint-disable-line
  const monthly = useMemo(() => calcReport(monthStart, nowD), [db]); // eslint-disable-line
  const custom = useMemo(() => {
    const f = new Date(rangeStart); f.setHours(0, 0, 0, 0);
    const t = new Date(rangeEnd); t.setHours(23, 59, 59, 999);
    return calcReport(f, t);
  }, [db, rangeStart, rangeEnd]); // eslint-disable-line

  const doBackup = () => {
    const payload = { app: "হিসাবখাতা-ব্যাকআপ", exportedAt: new Date().toISOString(), settings, data: db };
    // Minified JSON — no indent → dramatically smaller file (MB → KB).
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `hisabkhata-backup-${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  const doRestore = (file: File) => {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const j = JSON.parse(String(rd.result));
        if (j.data) update(() => j.data);
        if (j.settings) patch(j.settings);
        alert("রিস্টোর সম্পন্ন হয়েছে।");
      } catch { alert("ফাইলটি বৈধ ব্যাকআপ নয়।"); }
    };
    rd.readAsText(file);
  };

  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const doReset = () => {
    update(() => ({ parties: [], products: [], banks: [] }));
    setResetOpen(false); setResetConfirmText("");
    alert("সমস্ত ডাটা মুছে ফেলা হয়েছে।");
  };

  const [btBusy, setBtBusy] = useState(false);
  const connectBt = async () => {
    setBtBusy(true);
    try {
      const nav = navigator as Navigator & { bluetooth?: { requestDevice: (o: { acceptAllDevices: boolean }) => Promise<{ name?: string }> } };
      if (!nav.bluetooth) { alert("এই ডিভাইসে Web Bluetooth সাপোর্ট নেই।"); return; }
      const dev = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
      if (dev?.name) { patch({ bluetoothPrinter: dev.name }); alert(`প্রিন্টার সংযুক্ত: ${dev.name}`); }
    } catch (e) { console.warn("bt", e); } finally { setBtBusy(false); }
  };

  const [pinDraft, setPinDraft] = useState(settings.pin);
  const [openId, setOpenId] = useState<string | null>("profile");
  const toggle = (id: string) => setOpenId((v) => (v === id ? null : id));

  const onPhoto = (f: File | undefined) => {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => patch({ ownerImage: String(rd.result) });
    rd.readAsDataURL(f);
  };

  return (
    <div className="flex flex-col bg-transparent" style={{ fontFamily: "Kalpurush, system-ui, sans-serif" }}>
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 px-4 py-4 backdrop-blur-xl safe-top">
        <div className="flex items-center gap-3">
          <div className="relative">
            {settings.ownerImage ? (
              <img src={settings.ownerImage} alt="owner" className="h-14 w-14 rounded-full object-cover border-2 border-primary shadow-elevated" />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-full gradient-primary text-primary-foreground text-lg font-black shadow-elevated">
                {settings.ownerName.trim() ? settings.ownerName.trim().slice(0, 1).toUpperCase() : <User className="h-6 w-6" />}
              </div>
            )}
            <button
              onClick={() => photoRef.current?.click()}
              className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground shadow-card border-2 border-card"
              aria-label="ছবি বদলান"
            >
              <Camera className="h-3 w-3" />
            </button>
            <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-black text-foreground truncate">{settings.ownerName.trim() || "আপনার নাম দিন"}</h1>
            <p className="text-[11px] font-bold text-muted-foreground truncate">{settings.shopName.trim() || "দোকানের নাম সেট করুন নিচে থেকে"}</p>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-4 px-4 py-4">
        {/* Quick appearance controls */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card space-y-3">
          <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">অ্যাপিয়ারেন্স</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => patch({ theme: "light" })}
              className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold transition ${settings.theme === "light" ? "bg-primary text-primary-foreground ring-2 ring-primary/40 shadow-elevated" : "bg-muted text-muted-foreground"}`}
            >
              <Sun className="h-4 w-4" /> লাইট
            </button>
            <button
              onClick={() => patch({ theme: "dark" })}
              className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold transition ${settings.theme === "dark" ? "bg-primary text-primary-foreground ring-2 ring-primary/40 shadow-elevated" : "bg-muted text-muted-foreground"}`}
            >
              <Moon className="h-4 w-4" /> ডার্ক
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["bn", "en"] as Lang[]).map((l) => (
              <button
                key={l}
                onClick={() => patch({ language: l })}
                className={`rounded-xl py-2.5 text-xs font-extrabold transition ${settings.language === l ? "bg-accent text-accent-foreground ring-2 ring-accent/40 shadow-elevated" : "bg-muted text-muted-foreground"}`}
              >
                {l === "bn" ? "বাংলা" : "English"}
              </button>
            ))}
          </div>
        </div>

        <SectionCard id="reports" openId={openId} onToggle={toggle} index="১" icon={<BarChart3 className="h-5 w-5" />} title="ব্যবসার হিসাব ও রিপোর্ট" subtitle="সাপ্তাহিক, মাসিক ও কাস্টম">
          <ReportBlock title="সাপ্তাহিক (গত ৭ দিন)" r={weekly} />
          <ReportBlock title="মাসিক (চলতি মাস)" r={monthly} />
          <div className="px-4 py-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-muted-foreground">
              <Calendar className="h-4 w-4 text-primary" /> কাস্টম তারিখ
            </div>
            <div className="flex gap-2">
              <input type="date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold text-foreground" />
              <input type="date" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-2.5 py-2 text-xs font-bold text-foreground" />
            </div>
            <div className="mt-2"><ReportGrid r={custom} /></div>
          </div>
        </SectionCard>

        <SectionCard id="profile" openId={openId} onToggle={toggle} index="২" icon={<Store className="h-5 w-5" />} title="প্রোফাইল ও ব্র্যান্ডিং" subtitle="দোকান ও মালিকের তথ্য">
          <TextField icon={<Store className="h-4 w-4" />} label="দোকানের নাম" value={settings.shopName} onChange={(v) => patch({ shopName: v })} />
          <TextField icon={<User className="h-4 w-4" />} label="মালিকের নাম" value={settings.ownerName} onChange={(v) => patch({ ownerName: v })} />
          <TextField icon={<Phone className="h-4 w-4" />} label="মোবাইল নম্বর" value={settings.ownerMobile} onChange={(v) => patch({ ownerMobile: v })} type="tel" />
          <ToggleRow icon={<ImageIcon className="h-4 w-4" />} label="পণ্যের ছবি অন" checked={settings.productImages} onChange={(v) => patch({ productImages: v })} />
          <ToggleRow icon={<ImageIcon className="h-4 w-4" />} label="গ্রাহকের ছবি অন" checked={settings.customerImages} onChange={(v) => patch({ customerImages: v })} />
        </SectionCard>

        <SectionCard id="business" openId={openId} onToggle={toggle} index="৩" icon={<Printer className="h-5 w-5" />} title="মেমো ও প্রিন্টার" subtitle="ব্যবসা সেটিংস">
          <TextField icon={<FileText className="h-4 w-4" />} label="মেমো হেডার" value={settings.memoHeader} onChange={(v) => patch({ memoHeader: v })} />
          <TextAreaField icon={<FileText className="h-4 w-4" />} label="মেমো ফুটার" value={settings.memoFooter} onChange={(v) => patch({ memoFooter: v })} />
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-muted text-muted-foreground"><Bluetooth className="h-4 w-4" /></span>
            <div className="flex-1">
              <p className="text-sm font-bold text-foreground">ব্লুটুথ প্রিন্টার</p>
              <p className="text-[11px] font-bold text-muted-foreground">{settings.bluetoothPrinter || "কোনো প্রিন্টার সংযুক্ত নেই"}</p>
            </div>
            <button onClick={connectBt} disabled={btBusy} className="rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-black text-primary active:scale-95 disabled:opacity-50">
              {btBusy ? "..." : settings.bluetoothPrinter ? "পুনরায়" : "কানেক্ট"}
            </button>
          </div>
        </SectionCard>

        <SectionCard id="security" openId={openId} onToggle={toggle} index="৪" icon={<ShieldCheck className="h-5 w-5" />} title="নিরাপত্তা ও পিন" subtitle="৪-অঙ্কের পিন লক">
          <div className="px-4 py-3">
            <div className="mb-1.5 flex items-center gap-2 text-xs font-extrabold text-muted-foreground">
              <Lock className="h-4 w-4 text-primary" /> ৪-অঙ্কের পিন
            </div>
            <div className="flex gap-2">
              <input type="password" inputMode="numeric" maxLength={4} value={pinDraft} onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="৪ সংখ্যা" className="flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-black tracking-widest text-foreground focus:border-primary focus:outline-none" />
              <button onClick={() => {
                if (pinDraft.length !== 4) { alert("সঠিক ৪-অঙ্কের পিন লিখুন।"); return; }
                patch({ pin: pinDraft, pinEnabled: true });
                try { sessionStorage.setItem("bm-pin-unlocked", "1"); } catch { /* ignore */ }
                alert("পিন সেট হয়েছে।");
              }} className="rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-primary-foreground active:scale-95">সেভ</button>
            </div>
          </div>
          <ToggleRow icon={<Lock className="h-4 w-4" />} label="অ্যাপ খুললে পিন চাইবে" checked={settings.pinEnabled} onChange={(v) => {
            if (v && settings.pin.length !== 4) { alert("প্রথমে পিন সেট করুন।"); return; }
            patch({ pinEnabled: v });
          }} />
          <SelectRow icon={<Type className="h-4 w-4" />} label="ইন্টারফেস সাইজ" options={[{ v: "standard", l: "স্ট্যান্ডার্ড" }, { v: "compact", l: "কমপ্যাক্ট" }]} value={settings.uiSize} onChange={(v) => patch({ uiSize: v as UISize })} />
          <SelectRow icon={<Languages className="h-4 w-4" />} label="ভাষা" options={[{ v: "bn", l: "বাংলা" }, { v: "en", l: "English" }]} value={settings.language} onChange={(v) => patch({ language: v as Lang })} />
          <SelectRow icon={<Sun className="h-4 w-4" />} label="থিম" options={[{ v: "light", l: "লাইট" }, { v: "dark", l: "ডার্ক" }]} value={settings.theme} onChange={(v) => patch({ theme: v as Theme })} />
        </SectionCard>

        <SectionCard id="system" openId={openId} onToggle={toggle} index="৫" icon={<Database className="h-5 w-5" />} title="ব্যাকআপ ও রিসেট" subtitle="ডাটা ম্যানেজমেন্ট">
          <ActionRow icon={<Download className="h-4 w-4" />} label="ব্যাকআপ ডাউনলোড (JSON)" onClick={doBackup} />
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-muted text-muted-foreground"><Upload className="h-4 w-4" /></span>
            <div className="flex-1"><p className="text-sm font-bold text-foreground">ব্যাকআপ থেকে রিস্টোর</p></div>
            <button onClick={() => fileRef.current?.click()} className="rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-black text-primary active:scale-95">ফাইল</button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) doRestore(f); e.target.value = ""; }} />
          </div>
          <GoogleDriveBlock />
          <ActionRow icon={<Trash2 className="h-4 w-4 text-destructive" />} label="সমস্ত ডাটা রিসেট" onClick={() => setResetOpen(true)} danger />
        </SectionCard>

        <p className="pt-2 text-center text-[11px] font-bold text-muted-foreground">
          {settings.shopName.trim() ? `${settings.shopName.trim()} • ` : ""}মোট রেকর্ড: {bn(db.parties.length + db.products.length + db.banks.length)} • v১.১
        </p>
      </main>

      {resetOpen && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 px-6">
          <div className="w-full max-w-sm rounded-2xl bg-card p-5 shadow-elevated">
            <div className="mb-3 flex items-center gap-2">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-destructive/10"><Trash2 className="h-5 w-5 text-destructive" /></div>
              <h3 className="text-base font-black text-foreground">সব ডাটা রিসেট</h3>
            </div>
            <p className="text-sm font-bold text-foreground">এই কাজটি অপ্রত্যাবর্তনীয়।</p>
            <p className="mt-2 text-xs font-bold text-muted-foreground">নিশ্চিত হতে <span className="text-destructive">রিসেট</span> টাইপ করুন:</p>
            <input value={resetConfirmText} onChange={(e) => setResetConfirmText(e.target.value)} placeholder="রিসেট" className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold text-foreground" />
            <div className="mt-4 flex gap-2">
              <button onClick={() => { setResetOpen(false); setResetConfirmText(""); }} className="flex-1 rounded-xl bg-muted py-2.5 text-sm font-bold text-foreground">বাতিল</button>
              <button disabled={resetConfirmText.trim() !== "রিসেট"} onClick={doReset} className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-black text-destructive-foreground disabled:opacity-40">রিসেট</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionCard({ id, openId, onToggle, index, icon, title, subtitle, children }: { id: string; openId: string | null; onToggle: (id: string) => void; index: string; icon: ReactNode; title: string; subtitle: string; children: ReactNode }) {
  const open = openId === id;
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <button type="button" onClick={() => onToggle(id)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-muted/40">
        <span className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-muted/40 text-foreground">{icon}</span>
        <div className="flex-1">
          <h2 className="text-[15px] font-black leading-tight text-foreground"><span className="mr-1 text-muted-foreground">{index}.</span>{title}</h2>
          <p className="text-[11px] font-bold text-muted-foreground">{subtitle}</p>
        </div>
        <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <div className={`grid transition-all duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden"><div className="divide-y divide-border border-t border-border">{children}</div></div>
      </div>
    </section>
  );
}

function ReportBlock({ title, r }: { title: string; r: { sales: number; cash: number; due: number; profit: number } }) {
  return <div className="px-4 py-3"><p className="mb-2 text-xs font-extrabold text-muted-foreground">{title}</p><ReportGrid r={r} /></div>;
}
function ReportGrid({ r }: { r: { sales: number; cash: number; due: number; profit: number } }) {
  const items = [
    { l: "মোট বিক্রয়", v: r.sales, c: "from-blue-500 to-indigo-500" },
    { l: "নগদ প্রাপ্ত", v: r.cash, c: "from-emerald-500 to-teal-500" },
    { l: "মোট বাকি", v: r.due, c: "from-rose-500 to-pink-500" },
    { l: "নীট লাভ", v: r.profit, c: "from-amber-500 to-orange-500" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((it) => (
        <div key={it.l} className={`rounded-xl bg-gradient-to-br ${it.c} p-2.5 text-white shadow-card`}>
          <p className="text-[10px] font-bold opacity-90">{it.l}</p>
          <p className="mt-0.5 text-base font-black">৳ {bn(Math.abs(it.v))}</p>
        </div>
      ))}
    </div>
  );
}
function TextField({ icon, label, value, onChange, type = "text" }: { icon: ReactNode; label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div className="px-4 py-3">
      <label className="mb-1.5 flex items-center gap-2 text-xs font-extrabold text-muted-foreground"><span className="text-primary">{icon}</span>{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
    </div>
  );
}
function TextAreaField({ icon, label, value, onChange }: { icon: ReactNode; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="px-4 py-3">
      <label className="mb-1.5 flex items-center gap-2 text-xs font-extrabold text-muted-foreground"><span className="text-primary">{icon}</span>{label}</label>
      <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-bold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
    </div>
  );
}
function ActionRow({ icon, label, onClick, danger }: { icon: ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/60">
      <span className={`grid h-8 w-8 place-items-center rounded-lg ${danger ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>{icon}</span>
      <span className={`flex-1 text-sm font-bold ${danger ? "text-destructive" : "text-foreground"}`}>{label}</span>
    </button>
  );
}
function ToggleRow({ icon, label, checked, onChange }: { icon: ReactNode; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/60">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-muted text-muted-foreground">{icon}</span>
      <div className="flex-1"><p className="text-sm font-bold text-foreground">{label}</p></div>
      <span className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-primary" : "bg-muted"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${checked ? "left-5" : "left-0.5"}`} />
      </span>
    </button>
  );
}
function SelectRow({ icon, label, options, value, onChange }: { icon: ReactNode; label: string; options: { v: string; l: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-muted text-muted-foreground">{icon}</span>
      <span className="flex-1 text-sm font-bold text-foreground">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs font-black text-foreground focus:border-primary focus:outline-none">
        {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </div>
  );
}

function GoogleDriveBlock() {
  const { settings, patch } = useSettings();
  const { db } = useDB();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>("");
  const signedIn = !!settings.googleToken && (!settings.googleTokenExpiry || Date.now() < settings.googleTokenExpiry);

  const signIn = async () => {
    if (!settings.googleClientId.trim()) { setMsg("প্রথমে Google Client ID দিন"); return; }
    setBusy(true); setMsg("");
    try {
      const { googleSignIn } = await import("@/lib/drive");
      const { token, expiry } = await googleSignIn(settings.googleClientId.trim());
      patch({ googleToken: token, googleTokenExpiry: expiry });
      setMsg("✅ লগইন সফল");
    } catch (e) { setMsg("❌ " + (e as Error).message); }
    finally { setBusy(false); }
  };
  const signOut = async () => {
    if (settings.googleToken) { const { googleSignOut } = await import("@/lib/drive"); googleSignOut(settings.googleToken); }
    patch({ googleToken: "", googleTokenExpiry: 0, googleEmail: "", googleAutoSync: false });
    setMsg("লগআউট হয়েছে");
  };
  const syncNow = async () => {
    setBusy(true); setMsg("");
    try {
      const { uploadBackupToDrive } = await import("@/lib/drive");
      await uploadBackupToDrive({ app: "hisabkhata-backup", exportedAt: new Date().toISOString(), data: db });
      setMsg("✅ Drive-এ সিঙ্ক হয়েছে");
    } catch (e) { setMsg("❌ " + (e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="bg-muted/30">
      <div className="px-4 pt-3 pb-1">
        <p className="text-[11px] font-black uppercase tracking-wide text-muted-foreground">Google Drive অটো-সিঙ্ক</p>
        <p className="mt-0.5 text-[11px] font-bold text-muted-foreground">Google Cloud Console থেকে OAuth Client ID (Web) তৈরি করে নিচে বসান। স্কোপ: drive.file</p>
      </div>
      <TextField icon={<KeyRound className="h-4 w-4" />} label="Google OAuth Client ID" value={settings.googleClientId} onChange={(v) => patch({ googleClientId: v })} />
      {!signedIn ? (
        <button disabled={busy} onClick={signIn} className="mx-4 mb-2 flex w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 px-3 py-2.5 text-sm font-black text-white shadow-card active:scale-95 disabled:opacity-60">
          <Cloud className="h-4 w-4" /> Google দিয়ে লগইন করুন
        </button>
      ) : (
        <>
          <ToggleRow icon={<Cloud className="h-4 w-4" />} label="গুগল ড্রাইভ অটো-সিঙ্ক অন করুন" checked={settings.googleAutoSync} onChange={(v) => patch({ googleAutoSync: v })} />
          <div className="flex items-center gap-2 px-4 pb-2">
            <button disabled={busy} onClick={syncNow} className="flex-1 rounded-xl bg-primary/10 px-3 py-2 text-xs font-black text-primary active:scale-95 disabled:opacity-60">এখনই সিঙ্ক</button>
            <button disabled={busy} onClick={signOut} className="flex items-center gap-1 rounded-xl bg-destructive/10 px-3 py-2 text-xs font-black text-destructive active:scale-95"><LogOut className="h-3.5 w-3.5" /> লগআউট</button>
          </div>
        </>
      )}
      {msg && <p className="px-4 pb-2 text-[11px] font-bold text-muted-foreground">{msg}</p>}
    </div>
  );
}
