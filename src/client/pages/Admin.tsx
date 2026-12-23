import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Aurora, Button, Card, cn } from '../components/ui';
import { Icon } from '../components/Icon';

// Minimal content-administration console. It talks to the ADMIN_KEY-protected
// endpoints; when the server has no ADMIN_KEY configured everything is disabled.

interface AdminResult {
  acceptedCount?: number;
  rejectedCount?: number;
  accepted?: { id: string; prompt: string }[];
  rejected?: { index?: number; id?: string; field: string; message: string }[];
  error?: string;
}

const SAMPLE = `{
  "pack": "my-pack",
  "version": "1.0.0",
  "items": [
    {
      "id": "q-my-001",
      "gameType": "quiz-night",
      "category": "Science",
      "difficulty": "easy",
      "format": "multiple-choice",
      "prompt": "Which planet is known as the Red Planet?",
      "choices": ["Venus", "Mars", "Jupiter", "Mercury"],
      "correctAnswer": "Mars",
      "explanation": "Iron oxide on the surface gives Mars its red colour.",
      "tags": ["space"],
      "familyFriendly": true
    }
  ]
}`;

function parseInput(text: string): { items?: unknown[]; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { error: 'Paste a JSON pack or JSON array of items first.' };
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return { items: parsed };
    if (parsed && Array.isArray(parsed.items)) return { items: parsed.items };
    return { error: 'Expected a JSON array of items or an object with an "items" array.' };
  } catch (err) {
    return { error: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}` };
  }
}

export function AdminPage() {
  const [adminKey, setAdminKey] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState<AdminResult | null>(null);
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const call = async (path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: any }> => {
    const res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', 'x-admin-key': adminKey, ...(init?.headers ?? {}) },
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  };

  const unlock = async () => {
    setMessage(null);
    setBusy(true);
    try {
      const res = await call('/api/admin/content');
      if (!res.ok) {
        setResult(null);
        setMessage(res.data?.error ?? `Admin access refused (${res.status}).`);
        setUnlocked(false);
      } else {
        setUnlocked(true);
        setStats(res.data.stats ?? null);
        setMessage('Unlocked.');
      }
    } catch {
      setMessage('Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  const validate = async () => {
    const parsed = parseInput(text);
    if (parsed.error) {
      setMessage(parsed.error);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await call('/api/admin/content/validate', { method: 'POST', body: JSON.stringify({ items: parsed.items }) });
      if (!res.ok) setMessage(res.data?.error ?? 'Validation failed.');
      else {
        setResult(res.data);
        setMessage(`Checked ${parsed.items!.length} item(s): ${res.data.acceptedCount} valid, ${res.data.rejected?.length ?? 0} issue(s).`);
      }
    } finally {
      setBusy(false);
    }
  };

  const importItems = async () => {
    const parsed = parseInput(text);
    if (parsed.error) {
      setMessage(parsed.error);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await call('/api/admin/content/import', { method: 'POST', body: JSON.stringify({ items: parsed.items, commit: true }) });
      if (!res.ok) setMessage(res.data?.error ?? 'Import failed.');
      else {
        setResult(res.data);
        setMessage(`Imported ${res.data.acceptedCount} item(s). ${res.data.rejectedCount} rejected. Valid items are now live in the game library.`);
        const statsRes = await call('/api/admin/content');
        if (statsRes.ok) setStats(statsRes.data.stats ?? null);
      }
    } finally {
      setBusy(false);
    }
  };

  const exportContent = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await call('/api/admin/content/export');
      if (!res.ok) {
        setMessage(res.data?.error ?? 'Export failed.');
        return;
      }
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'game-night-content-export.json';
      a.click();
      URL.revokeObjectURL(url);
      setMessage(`Exported ${res.data.items?.length ?? 0} items.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 px-5 pt-6 pb-10">
      <Aurora />
      <header className="flex items-center justify-between">
        <Link to="/" className="btn btn-ghost btn-sm">
          ← Home
        </Link>
        <span className="text-xs font-extrabold tracking-[0.24em] text-white/50 uppercase">Content admin</span>
        <span className="w-12" />
      </header>

      <div>
        <h1 className="text-3xl font-black">Content administration</h1>
        <p className="mt-1 text-sm text-white/60">
          Private tool for the session host. It is disabled unless the server was started with an <code className="rounded bg-white/10 px-1">ADMIN_KEY</code> environment variable. Players never see this data or these controls.
        </p>
      </div>

      {!unlocked && (
        <Card className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void unlock();
            }}
          >
            <input className="input" type="password" placeholder="Admin key" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} autoComplete="off" aria-label="Admin key" />
            <Button type="submit" disabled={busy || !adminKey}>
              {busy ? '…' : 'Unlock'}
            </Button>
          </form>
          <p className="text-xs text-white/45">Running locally? Start the server with <code className="rounded bg-white/10 px-1">ADMIN_KEY=choose-a-long-key npm run dev</code>.</p>
        </Card>
      )}

      {message && (
        <div
          role="status"
          className={cn(
            'rounded-2xl border px-4 py-3 text-sm font-semibold',
            /refused|Invalid|failed|disabled|Could not|Expected|Enter|Paste/i.test(message) ? 'border-amber-300/35 bg-amber-400/10 text-amber-100' : 'border-cyan-300/30 bg-cyan-400/10 text-cyan-100',
          )}
        >
          {message}
        </div>
      )}

      {unlocked && (
        <>
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">Import content</h2>
              <Button variant="secondary" size="sm" onClick={() => setText(SAMPLE)}>
                Load sample
              </Button>
            </div>
            <p className="mt-1 text-sm text-white/60">
              Paste a JSON array or pack with an <code className="rounded bg-white/10 px-1">items</code> array. Every item is validated (required fields, choices, correct answers, explanations, duplicates) before anything is saved. Imported items are stored in the database and override or extend the bundled packs. AI-drafted content must be checked by a person here before it goes live.
            </p>
            <textarea
              className="input mt-3 min-h-56 font-mono text-xs leading-relaxed"
              placeholder="Paste JSON here…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              aria-label="Content JSON"
            />
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Button variant="secondary" onClick={validate} disabled={busy}>
                Check (no changes)
              </Button>
              <Button onClick={importItems} disabled={busy}>
                Validate & Import
              </Button>
              <Button variant="cyan" className="col-span-2 sm:col-span-1" onClick={exportContent} disabled={busy}>
                Export all as JSON
              </Button>
            </div>
          </Card>

          {result && (
            <Card className="space-y-2">
              <h2 className="text-lg font-extrabold">Validation result</h2>
              <p className="text-sm text-white/70">
                Accepted: <span className="font-black text-emerald-300">{result.acceptedCount ?? 0}</span> · Rejected issues: <span className="font-black text-rose-300">{result.rejected?.length ?? 0}</span>
              </p>
              {result.accepted && result.accepted.length > 0 && (
                <ul className="thin-scroll max-h-40 space-y-1 overflow-y-auto text-sm text-emerald-100/90">
                  {result.accepted.map((a) => (
                    <li key={a.id} className="flex items-center gap-1.5 truncate rounded-lg bg-emerald-500/10 px-2.5 py-1.5">
                      <Icon name="check" className="h-3.5 w-3.5 shrink-0 text-emerald-300" strokeWidth={2.6} /> {a.id}: {a.prompt}
                    </li>
                  ))}
                </ul>
              )}
              {result.rejected && result.rejected.length > 0 && (
                <ul className="thin-scroll max-h-48 space-y-1 overflow-y-auto text-sm text-rose-100/90">
                  {result.rejected.map((r, i) => (
                    <li key={`${r.id ?? r.index ?? 'x'}-${r.field}-${i}`} className="flex items-start gap-1.5 rounded-lg bg-rose-500/10 px-2.5 py-1.5">
                      <Icon name="x" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" strokeWidth={2.6} /> {r.id ?? `Item ${(r.index ?? 0) + 1}`} — <span className="font-mono">{r.field}</span>: {r.message}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {stats && (
            <Card>
              <h2 className="text-lg font-extrabold">Library stats</h2>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
                {Object.entries(stats)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => (
                    <div key={type} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-1.5">
                      <span className="truncate text-white/65">{type}</span>
                      <span className="font-black tabular-nums">{count}</span>
                    </div>
                  ))}
              </div>
            </Card>
          )}

          <p className="text-xs text-white/45">
            To hide a bad question without deleting the pack, use the override endpoint (<code className="rounded bg-white/10 px-1">POST /api/admin/content/override</code> with the admin key and <code className="rounded bg-white/10 px-1">{'{ id, deactivated: true }'}</code>). Full details are in docs/DEPLOYMENT.md.
          </p>
        </>
      )}
    </main>
  );
}
