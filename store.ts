import { useEffect, useState, useCallback, useRef } from "react";
import { getSettings } from "./settings";

export type TxEntry = {
  id: string;
  type: "credit" | "debit";
  amount: number;
  description: string;
  date: string;
  attachment?: string; // base64 image for receipts
};

export type Party = {
  id: string;
  kind: "customer" | "supplier";
  name: string;
  mobile: string;
  address: string;
  createdAt: string;
  updatedAt?: string;
  entries: TxEntry[];
  image?: string;
};

export type Product = {
  id: string;
  name: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  sold: number;
  createdAt: string;
  image?: string | null;
};

export type BankTx = {
  id: string;
  type: "deposit" | "withdraw";
  amount: number;
  description: string;
  date: string;
};

export type Bank = {
  id: string;
  name: string;
  accountNumber?: string;
  opening: number;
  entries: BankTx[];
  createdAt: string;
};

type DB = {
  parties: Party[];
  products: Product[];
  banks: Bank[];
};

const KEY = "bm-app-v1";
const IDB_NAME = "bm-app-db";
const IDB_STORE = "app-state";
const IDB_KEY = "main";

const empty: DB = { parties: [], products: [], banks: [] };

function openIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = window.indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(IDB_STORE)) {
        database.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

async function readIndexedDB(): Promise<DB | null> {
  try {
    const database = await openIndexedDB();
    return await new Promise<DB | null>((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const request = store.get(IDB_KEY);
      request.onsuccess = () => {
        database.close();
        const value = request.result;
        resolve(value ? { ...empty, ...value } : null);
      };
      request.onerror = () => {
        database.close();
        reject(request.error ?? new Error("IndexedDB read failed"));
      };
    });
  } catch {
    return null;
  }
}

async function writeIndexedDB(db: DB): Promise<void> {
  const database = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    store.put(db, IDB_KEY);
    tx.oncomplete = () => {
      database.close();
      resolve();
    };
    tx.onerror = () => {
      database.close();
      reject(tx.error ?? new Error("IndexedDB write failed"));
    };
  });
}

function read(): DB {
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    return { ...empty, ...JSON.parse(raw) };
  } catch {
    return empty;
  }
}

async function readPersisted(): Promise<DB> {
  // Race IDB against a short timeout so a hung/blocked IDB never freezes the UI offline.
  const idbPromise = readIndexedDB().catch(() => null);
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 1200));
  const indexed = await Promise.race([idbPromise, timeout]);
  const local = read();
  const isEmpty = (x: DB | null) =>
    !x || (x.parties.length === 0 && x.products.length === 0 && x.banks.length === 0);
  // If IDB is empty/corrupt but LocalStorage backup has data → restore from LS mirror.
  if (isEmpty(indexed) && !isEmpty(local)) {
    try { await writeIndexedDB(local); } catch { /* ignore */ }
    return local;
  }
  if (indexed) {
    if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(indexed));
    return indexed;
  }
  return local;
}

let driveSyncTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleDriveSync(db: DB) {
  if (typeof window === "undefined") return;
  const s = getSettings();
  if (!s.googleAutoSync || !s.googleToken) return;
  if (!navigator.onLine) return;
  if (s.googleTokenExpiry && Date.now() > s.googleTokenExpiry) return;
  clearTimeout(driveSyncTimer);
  driveSyncTimer = setTimeout(() => {
    import("./drive").then(({ uploadBackupToDrive }) =>
      uploadBackupToDrive({ app: "hisabkhata-backup", exportedAt: new Date().toISOString(), data: db }),
    ).catch((e) => console.warn("drive sync", e));
  }, 2500);
}

async function write(db: DB) {
  if (typeof window === "undefined") return;
  // Dual-layer synchronous mirror: LocalStorage first (instant), then IndexedDB.
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota */ }
  try {
    await writeIndexedDB(db);
  } catch {
    /* ignore */
  } finally {
    window.dispatchEvent(new CustomEvent("bm-db-change"));
    scheduleDriveSync(db);
  }
}

export function refreshDB() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("bm-db-change"));
}

export function useDB() {
  const [db, setDb] = useState<DB>(() => (typeof window !== "undefined" ? read() : empty));
  const selfWrite = useRef(false);

  useEffect(() => {
    // Async hydrate from IndexedDB / LS backup. If both empty, keep in-memory state.
    readPersisted().then((persisted) => {
      const isEmpty = (x: DB) =>
        x.parties.length === 0 && x.products.length === 0 && x.banks.length === 0;
      setDb((prev) => (isEmpty(persisted) && !isEmpty(prev) ? prev : persisted));
    });
    const h = () => {
      // Skip re-read triggered by our own write (already reflected via setDb).
      if (selfWrite.current) { selfWrite.current = false; return; }
      readPersisted().then(setDb);
    };
    window.addEventListener("bm-db-change", h);
    window.addEventListener("storage", h);
    return () => {
      window.removeEventListener("bm-db-change", h);
      window.removeEventListener("storage", h);
    };
  }, []);

  const update = useCallback((fn: (d: DB) => DB) => {
    const next = fn(read());
    selfWrite.current = true;
    setDb(next);
    // Fire-and-forget async write; never blocks UI. Errors already swallowed inside.
    void write(next);
    return next;
  }, []);

  const refresh = useCallback(async () => {
    const persisted = await readPersisted();
    setDb(persisted);
    return persisted;
  }, []);

  return { db, update, refresh };
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const now = () => new Date().toISOString();

/** Round to 2 decimal places without lossy accumulation. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- helpers ----------
export function partyBalance(p: Party) {
  let due = 0;
  let received = 0;
  for (const e of p.entries) {
    if (e.type === "credit") due += e.amount;
    else received += e.amount;
  }
  return { due: round2(due - received), totalCredit: round2(due), totalReceived: round2(received) };
}

export function bankBalance(b: Bank) {
  let dep = 0;
  let wd = 0;
  for (const e of b.entries) {
    if (e.type === "deposit") dep += e.amount;
    else wd += e.amount;
  }
  return {
    balance: round2(b.opening + dep - wd),
    totalDeposit: round2(dep + b.opening),
    totalWithdraw: round2(wd),
  };
}

/** Format number preserving decimals (up to 2). Uses Bangla digits when language=bn. */
export function bn(n: number) {
  const rounded = round2(n);
  const abs = Math.abs(rounded);
  const hasDec = Math.round(abs * 100) % 100 !== 0;
  const s = hasDec
    ? abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(abs).toLocaleString("en-IN");
  const signed = rounded < 0 ? "-" + s : s;
  const lang = getSettings().language;
  if (lang !== "bn") return signed;
  const map: Record<string, string> = {
    "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪",
    "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯",
  };
  return signed.replace(/\d/g, (d) => map[d]);
}

export function bnDate(iso: string) {
  const d = new Date(iso);
  const lang = getSettings().language;
  if (lang === "en") {
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }
  const dd = bn(d.getDate());
  const months = ["জানু","ফেব","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগ","সেপ্ট","অক্ট","নভে","ডিসে"];
  return `${dd} ${months[d.getMonth()]} ${bn(d.getFullYear())}`;
}
