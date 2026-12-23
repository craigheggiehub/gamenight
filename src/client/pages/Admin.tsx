import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ContentItem } from '../../shared/types';
import type { ContentOverride } from '../../server/content';
import { Aurora, Button, Card, cn } from '../components/ui';
import { Icon } from '../components/Icon';
import { SiteNav } from '../components/SiteNav';

// Minimal content-administration console. It talks to the ADMIN_KEY-protected
// endpoints; when the server has no ADMIN_KEY configured everything is disabled.

interface AdminResult {
  acceptedCount?: number;
  rejectedCount?: number;
  accepted?: { id: string; prompt: string }[];
  rejected?: { index?: number; id?: string; field: string; message: string }[];
  error?: string;
}

interface AdminContentPayload {
  items?: ContentItem[];
  deactivatedItems?: ContentItem[];
  overrides?: ContentOverride[];
  stats?: Record<string, number>;
  error?: string;
}

const REVIEW_LIMIT = 60;
type ReviewFilter = 'all' | 'flagged' | 'deactivated';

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

function answerText(item: ContentItem): string {
  const parts: string[] = [];
  if (item.correctAnswer) parts.push(String(item.correctAnswer));
  if (item.numericAnswer !== undefined) parts.push(`${item.numericAnswer}${item.unit ? ` ${item.unit}` : ''}`);
  if (item.acceptedAnswers && item.acceptedAnswers.length > 0) parts.push(item.acceptedAnswers.join(', '));
  if (item.survey?.answers && item.survey.answers.length > 0) parts.push(item.survey.answers.map((a) => a.text).join(', '));
  if (parts.length === 0 && item.clues && item.clues.length > 0) parts.push(item.clues.join(' / '));
  return parts.join(' · ');
}

export function AdminPage() {
  const [adminKey, setAdminKey] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState<AdminResult | null>(null);
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [overrides, setOverrides] = useState<ContentOverride[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reviewQuery, setReviewQuery] = useState('');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [rowBusy, setRowBusy] = useState<string | null>(null);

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

  // The admin endpoint lists active library items only. Keep any item we already
  // loaded when it becomes hidden so it stays visible and can be restored here.
  const applyContent = (data: AdminContentPayload | null, preserve?: ContentItem) => {
    if (!data || typeof data !== 'object') return;
    const incoming = Array.isArray(data.items) ? data.items : [];
    const hiddenIncoming = Array.isArray(data.deactivatedItems) ? data.deactivatedItems : [];
    const nextOverrides = Array.isArray(data.overrides) ? data.overrides : [];
    const hiddenIds = new Set(nextOverrides.filter((o) => o.deactivated).map((o) => o.id));
    setStats(data.stats ?? null);
    setOverrides(nextOverrides);
    setItems((prev) => {
      const map = new Map([...incoming, ...hiddenIncoming].map((item) => [item.id, item] as const));
      for (const old of prev) {
        if (!map.has(old.id) && hiddenIds.has(old.id)) map.set(old.id, old);
      }
      if (preserve && !map.has(preserve.id)) map.set(preserve.id, preserve);
      return [...map.values()];
    });
  };

  const refreshContent = async (preserve?: ContentItem) => {
    const refreshed = await call('/api/admin/content');
    if (refreshed.ok) applyContent(refreshed.data, preserve);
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
        applyContent(res.data);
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
        await refreshContent();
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

  const overrideById = useMemo(() => new Map(overrides.map((o) => [o.id, o] as const)), [overrides]);

  const reviewRows = useMemo(() => {
    const rows = items.map((item) => ({ item, override: overrideById.get(item.id) }));
    const known = new Set(items.map((i) => i.id));
    for (const ov of overrides) {
      if (known.has(ov.id)) continue;
      rows.push({
        item: {
          id: ov.id,
          gameType: '',
          category: '',
          difficulty: 'easy',
          prompt: 'Hidden item (the server does not return hidden items in the library list).',
        },
        override: ov,
      });
    }
    return rows;
  }, [items, overrides, overrideById]);

  const flaggedCount = overrides.filter((o) => o.flagged).length;
  const deactivatedCount = overrides.filter((o) => o.deactivated).length;

  const filteredRows = useMemo(() => {
    const q = reviewQuery.trim().toLowerCase();
    return reviewRows.filter(({ item, override }) => {
      if (reviewFilter === 'flagged' && !override?.flagged) return false;
      if (reviewFilter === 'deactivated' && !override?.deactivated) return false;
      if (!q) return true;
      const haystack = `${item.id} ${item.prompt} ${answerText(item)} ${item.category} ${item.gameType}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [reviewRows, reviewFilter, reviewQuery]);

  const shownRows = filteredRows.slice(0, REVIEW_LIMIT);

  const overrideItem = async (item: ContentItem, patch: { flagged?: boolean; deactivated?: boolean }) => {
    const id = item.id;
    const existing = overrideById.get(id);
    const flagged = patch.flagged ?? existing?.flagged ?? false;
    const deactivated = patch.deactivated ?? existing?.deactivated ?? false;
    const note = patch.flagged === true ? (existing?.note || 'Flagged for review') : existing?.note;
    setRowBusy(id);
    setMessage(null);
    try {
      const res = await call('/api/admin/content/override', {
        method: 'POST',
        body: JSON.stringify({ id, flagged, deactivated, ...(note !== undefined ? { note } : {}) }),
      });
      if (!res.ok) {
        setMessage(res.data?.error ?? 'Could not update that item.');
        return;
      }
      await refreshContent(item);
      if (deactivated) setMessage(`Hidden "${item.id}" from games. Restore it any time from the Deactivated filter.`);
      else if (flagged) setMessage(`Flagged "${item.id}" for review.`);
      else if (patch.flagged === false) setMessage(`Unflagged "${item.id}".`);
      else setMessage(`Restored "${item.id}" to the game library.`);
    } catch {
      setMessage('Could not reach the server.');
    } finally {
      setRowBusy(null);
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
      <SiteNav />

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
          <Card className="space-y-3">
            <div>
              <h2 className="text-lg font-extrabold">Review content</h2>
              <p className="mt-1 text-sm text-white/60">
                Flag a question or prompt that needs checking, or hide it from games straight away. Hidden items stay out of every game until you restore them.
              </p>
            </div>
            <input
              className="input"
              placeholder="Search id, prompt, answer, category or game…"
              value={reviewQuery}
              onChange={(e) => setReviewQuery(e.target.value)}
              aria-label="Search content to review"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'all' as const, label: 'All', count: reviewRows.length },
                { id: 'flagged' as const, label: 'Flagged', count: flaggedCount },
                { id: 'deactivated' as const, label: 'Deactivated', count: deactivatedCount },
              ]).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={reviewFilter === f.id}
                  onClick={() => setReviewFilter(f.id)}
                  className={cn(
                    'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-extrabold',
                    reviewFilter === f.id ? 'border-transparent bg-gradient-to-r from-pink-500 to-violet-500 text-white' : 'border-white/15 bg-white/5 text-white/70',
                  )}
                >
                  {f.label}
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[0.65rem] font-black', reviewFilter === f.id ? 'bg-black/25 text-white' : 'bg-white/10 text-white/65')}>{f.count}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-white/55">
              Showing {shownRows.length} of {filteredRows.length} matching item{filteredRows.length === 1 ? '' : 's'}.
              {filteredRows.length > REVIEW_LIMIT ? ` Narrow the search to see the rest.` : ''}
            </p>
            {shownRows.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-white/55">No content matches this search and filter.</p>
            ) : (
              <div className="thin-scroll max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                {shownRows.map(({ item, override }) => {
                  const answer = answerText(item);
                  const flagged = !!override?.flagged;
                  const deactivated = !!override?.deactivated;
                  const rowWorking = rowBusy === item.id;
                  const isPlaceholder = !item.gameType;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'rounded-2xl border p-3',
                        deactivated ? 'border-rose-400/35 bg-rose-500/8' : flagged ? 'border-amber-300/35 bg-amber-400/8' : 'border-white/10 bg-black/20',
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.65rem] font-extrabold tracking-wide text-white/55 uppercase">
                            {item.gameType && <span>{item.gameType}</span>}
                            {item.category && <span>· {item.category}</span>}
                            <span className="font-mono text-[0.68rem] tracking-normal normal-case text-white/50">{item.id}</span>
                          </div>
                          <p className={cn('mt-1 text-sm font-bold break-words', isPlaceholder ? 'text-white/55 italic' : 'text-white/90')}>{item.prompt}</p>
                          {answer && (
                            <p className="mt-1 text-xs break-words text-white/65">
                              <span className="font-extrabold text-white/80">Answer:</span> {answer}
                            </p>
                          )}
                          {(flagged || deactivated || override?.note) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {flagged && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[0.65rem] font-extrabold text-amber-100 uppercase">
                                  <Icon name="warning" className="h-3 w-3" /> Flagged
                                </span>
                              )}
                              {deactivated && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[0.65rem] font-extrabold text-rose-100 uppercase">
                                  <Icon name="eyeOff" className="h-3 w-3" /> Deactivated
                                </span>
                              )}
                              {override?.note && <span className="text-[0.68rem] text-white/60">{override.note}</span>}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={rowWorking}
                            aria-label={`${flagged ? 'Unflag' : 'Flag'} ${item.id}`}
                            onClick={() => void overrideItem(item, { flagged: !flagged })}
                          >
                            {flagged ? 'Unflag' : <><Icon name="warning" className="h-3.5 w-3.5" /> Flag</>}
                          </Button>
                          <Button
                            size="sm"
                            variant={deactivated ? 'secondary' : 'danger'}
                            disabled={rowWorking}
                            aria-label={`${deactivated ? 'Restore' : 'Hide'} ${item.id}`}
                            onClick={() => void overrideItem(item, { deactivated: !deactivated })}
                          >
                            {deactivated ? <><Icon name="check" className="h-3.5 w-3.5" /> Restore</> : <><Icon name="eyeOff" className="h-3.5 w-3.5" /> Hide</>}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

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

          <p className="text-xs text-white/50">
            <b className="font-bold text-white/70">Review tip:</b> flag an item while you check the fact with another source, then hide it if it should not appear in games. Hidden items are removed from the live library at once and can be restored from the Deactivated filter. Overrides apply without changing the original content pack.
          </p>
        </>
      )}
    </main>
  );
}
