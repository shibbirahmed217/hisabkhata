import { type ReactNode, useState, useEffect } from "react";
import { X, Loader2, Trash2, CheckCircle2 } from "lucide-react";

export function Sheet({
  open, onClose, title, children,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-3xl bg-card shadow-elevated animate-in slide-in-from-bottom duration-200 max-h-[92dvh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-border px-5 pt-4 pb-3">
          <div className="h-1.5 w-12 rounded-full bg-muted absolute left-1/2 -translate-x-1/2 -top-3" />
          <h3 className="text-base font-bold text-foreground">{title}</h3>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-muted text-muted-foreground hover:bg-secondary" aria-label="close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 ${props.className ?? ""}`}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 ${props.className ?? ""}`}
    />
  );
}

export function PrimaryBtn({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={`w-full rounded-xl gradient-primary py-3 text-sm font-bold text-primary-foreground shadow-card active:scale-[0.98] transition disabled:opacity-50 ${rest.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function Confirm({ open, message, onCancel, onConfirm }: { open: boolean; message: string; onCancel: () => void; onConfirm: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center px-6">
      <div className="absolute inset-0 bg-black/50" onClick={onCancel} />
      <div className="relative w-full max-w-xs rounded-2xl bg-card p-5 shadow-elevated">
        <p className="text-sm text-foreground">{message}</p>
        <div className="mt-4 flex gap-2">
          <button onClick={onCancel} className="flex-1 rounded-xl bg-muted py-2.5 text-sm font-semibold text-foreground">বাতিল</button>
          <button onClick={onConfirm} className="flex-1 rounded-xl gradient-danger py-2.5 text-sm font-bold text-destructive-foreground">নিশ্চিত</button>
        </div>
      </div>
    </div>
  );
}

/** Toast with animated green tick for success feedback. */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const show = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2000);
  };
  const node = msg ? (
    <div className="fixed bottom-28 left-1/2 z-[70] -translate-x-1/2 animate-in fade-in slide-in-from-bottom-2 duration-200">
      <div className="flex items-center gap-2 rounded-full bg-[color:var(--success)] px-4 py-2.5 text-xs font-bold text-white shadow-elevated">
        <CheckCircle2 className="h-4 w-4 animate-in zoom-in duration-300" strokeWidth={3} />
        {msg}
      </div>
    </div>
  ) : null;
  return { show, node };
}

export function DeletingOverlay({ show, label = "ডিলিট হচ্ছে..." }: { show: boolean; label?: string }) {
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-card px-8 py-6 shadow-elevated">
        <div className="grid h-14 w-14 place-items-center rounded-full bg-destructive/10">
          <Trash2 className="h-6 w-6 text-destructive animate-pulse" />
        </div>
        <Loader2 className="h-5 w-5 animate-spin text-destructive" />
        <p className="text-sm font-bold text-foreground">{label}</p>
      </div>
    </div>
  );
}

export function useDeleting() {
  const [busy, setBusy] = useState(false);
  const run = (fn: () => void, ms = 500) => {
    setBusy(true);
    setTimeout(() => {
      try { fn(); } finally { setBusy(false); }
    }, ms);
  };
  return { busy, run, overlay: <DeletingOverlay show={busy} /> };
}

/** Segmented control — clear active state with primary highlight. */
export function Segmented<T extends string>({
  value, onChange, options,
}: { value: T; onChange: (v: T) => void; options: { v: T; l: string; tone?: "primary" | "success" | "danger" }[] }) {
  return (
    <div className="flex rounded-2xl bg-muted p-1 gap-1">
      {options.map((o) => {
        const active = value === o.v;
        const activeCls =
          o.tone === "success"
            ? "bg-[color:var(--success)] text-white ring-2 ring-[color:var(--success)]/40"
            : o.tone === "danger"
              ? "bg-destructive text-destructive-foreground ring-2 ring-destructive/40"
              : "bg-primary text-primary-foreground ring-2 ring-primary/40";
        return (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            className={`flex-1 rounded-xl py-2.5 text-sm font-extrabold transition shadow-sm ${active ? `${activeCls} shadow-elevated scale-[1.01]` : "text-muted-foreground"}`}
          >
            {o.l}
          </button>
        );
      })}
    </div>
  );
}

void useEffect;
