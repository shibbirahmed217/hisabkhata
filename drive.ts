// Google Drive sync — uses Google Identity Services token client (no external OAuth setup on our side).
// User supplies their own OAuth Client ID from Google Cloud Console (scope: drive.file).
// We upload/update a single JSON backup file named "hisabkhata-backup.json" in the user's Drive.

import { getSettings } from "./settings";

const GIS_SRC = "https://accounts.google.com/gsi/client";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FILE_NAME = "hisabkhata-backup.json";

type Win = Window & {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (o: {
          client_id: string;
          scope: string;
          callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void;
        }) => { requestAccessToken: (o?: { prompt?: string }) => void };
        revoke: (t: string, cb: () => void) => void;
      };
    };
  };
};

let gisLoading: Promise<void> | null = null;
async function loadGIS(): Promise<void> {
  if (typeof window === "undefined") return;
  const w = window as Win;
  if (w.google?.accounts?.oauth2) return;
  if (gisLoading) return gisLoading;
  gisLoading = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google script লোড হয়নি (ইন্টারনেট চেক করুন)"));
    document.head.appendChild(s);
  });
  return gisLoading;
}

export async function googleSignIn(clientId: string): Promise<{ token: string; expiry: number }> {
  if (!clientId.trim()) throw new Error("Google Client ID প্রয়োজন");
  await loadGIS();
  const w = window as Win;
  const oauth2 = w.google?.accounts?.oauth2;
  if (!oauth2) throw new Error("Google লগইন লোড ব্যর্থ");
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) reject(new Error(r.error || "টোকেন পাওয়া যায়নি"));
        else resolve({ token: r.access_token, expiry: Date.now() + (Number(r.expires_in || 3600) * 1000) });
      },
    });
    client.requestAccessToken({ prompt: "consent" });
  });
}

export function googleSignOut(token: string) {
  try {
    const w = window as Win;
    w.google?.accounts?.oauth2?.revoke(token, () => {});
  } catch { /* ignore */ }
}

async function findExistingFileId(token: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`Drive list ব্যর্থ (${r.status})`);
  const j = (await r.json()) as { files?: { id: string }[] };
  return j.files?.[0]?.id ?? null;
}

export async function uploadBackupToDrive(payload: unknown): Promise<void> {
  const s = getSettings();
  const token = s.googleToken;
  if (!token) throw new Error("Google লগইন করা নেই");
  if (s.googleTokenExpiry && Date.now() > s.googleTokenExpiry) throw new Error("টোকেন মেয়াদ শেষ — আবার লগইন করুন");

  const fileId = await findExistingFileId(token);
  const metadata = { name: FILE_NAME, mimeType: "application/json" };
  const body = JSON.stringify(payload);
  const boundary = "----bmboundary" + Math.random().toString(36).slice(2);
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;

  const url = fileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const r = await fetch(url, {
    method: fileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipart,
  });
  if (!r.ok) throw new Error(`Drive আপলোড ব্যর্থ (${r.status})`);
}
