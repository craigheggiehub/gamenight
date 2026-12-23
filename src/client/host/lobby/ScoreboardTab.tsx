import { useState } from 'react';
import {
  DEFAULT_TEAM_NAMES,
  TEAM_COLORS,
  TEAM_ICONS,
  type ControllerState,
} from '../../../shared/types';
import { Button, Card, EmptyState, SectionTitle, cn } from '../../components/ui';
import { QrCode, displayUrl, joinUrl, prettyAddress } from '../../components/QrCode';
import { Icon } from '../../components/Icon';
import { TvCastCard } from '../../components/TvCast';
import { ShareLinks } from '../../components/ShareLinks';
import { ScoreSheet } from '../ScoreSheet';
import { PointsLeaderboard } from '../../components/Leaderboard';
import type { ActFn } from './shared';

// ---------------------------------------------------------------------------
// Scoreboard tab
// ---------------------------------------------------------------------------
export function ScoreboardTab({
  state,
  tvConnected,
  act,
  onOpenGames,
  onToast,
}: {
  state: ControllerState;
  tvConnected: boolean;
  act: ActFn;
  onOpenGames: () => void;
  onToast: (msg: string) => void;
}) {
  const { session } = state;
  const [sheet, setSheet] = useState<{
    open: boolean;
    teamId: string | null;
    playerId: string | null;
    tab?: 'leaderboard' | 'award';
  }>({ open: false, teamId: null, playerId: null });
  const [showHistory, setShowHistory] = useState(false);
  const dv = displayUrl(session.code, session.pairCode);
  const ju = joinUrl(session.code);
  const lastUndoable = session.scoreEvents.filter((e) => !e.undone && e.kind !== 'undo' && e.kind !== 'championship').slice(-1)[0] ?? null;

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} copied.`);
    } catch {
      onToast('Could not copy automatically. Copy it from the box instead.');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="stage-card relative overflow-hidden">
        <div className="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-pink-500/25 blur-3xl" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="eyebrow"><Icon name="sparkles" className="h-3.5 w-3.5" /> Stage pass</div>
            <div className="mt-1 font-mono text-4xl font-black tracking-[0.18em] text-white [text-shadow:0_0_28px_rgba(253,224,71,0.35)]">{session.code}</div>
            <div className="mt-1 text-sm text-white/65">
              Pair code <span className="font-mono text-lg font-extrabold tracking-widest text-pink-300">{session.pairCode}</span>
            </div>
          </div>
          <div className="text-right">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold',
                tvConnected ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : 'border-white/15 bg-white/5 text-white/60',
              )}
            >
              <span className={cn('h-2 w-2 rounded-full', tvConnected ? 'bg-emerald-400' : 'bg-white/40')} />
              {tvConnected ? 'TV connected' : 'TV not connected'}
            </span>
            {state.presence.players > 0 && (
              <div className="mt-1 text-xs font-bold text-cyan-200">{state.presence.players} player phone{state.presence.players === 1 ? '' : 's'}</div>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="panel-dark rounded-2xl border-pink-300/25 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold tracking-[0.18em] text-pink-200 uppercase"><Icon name="phone" className="h-3.5 w-3.5" /> Players join here</div>
            <div className="flex items-center gap-3">
              <QrCode text={ju} size={96} alt="QR code for players to join this session" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm font-extrabold break-all text-white">{prettyAddress(ju)}</div>
                <p className="mt-1 text-xs text-white/60">Scan on a phone or type the short link. Session code {session.code}.</p>
                <ShareLinks code={session.code} className="mt-2" />
              </div>
            </div>
          </div>
          <div className="panel-dark rounded-2xl border-cyan-300/25 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold tracking-[0.18em] text-cyan-200 uppercase"><Icon name="tv" className="h-3.5 w-3.5" /> TV display</div>
            <div className="flex items-center gap-3">
              <QrCode text={dv} size={96} alt="QR code for the TV display link" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm font-extrabold break-all text-white">{prettyAddress(dv)}</div>
                <p className="mt-1 text-xs text-white/60">Type this into a TV browser, or use the safe cast button below.</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => copy(dv, 'Display link')}>
                  Copy TV link
                </Button>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <TvCastCard code={session.code} pairCode={session.pairCode} tvConnected={tvConnected} onToast={onToast} />
        </div>
        <p className="mt-3 text-xs text-white/45">
          Playing without a TV? Read questions aloud or open the display on another device when you need it.
        </p>
      </Card>

      {session.recovery && (
        <Card className="border-amber-300/30 bg-amber-400/10 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-[0.18em] text-amber-200 uppercase">
                <Icon name="key" className="h-3.5 w-3.5" /> Host recovery code
              </div>
              <div className="mt-1 font-mono text-2xl font-black tracking-[0.16em] text-white">{session.recovery.code}</div>
              <p className="mt-1 text-xs leading-relaxed text-white/65">
                Enter this on another phone at Home → Recover host to move host control. Valid for the night (24 hours), single use.
              </p>
            </div>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={() => copy(session.recovery!.code, 'Recovery code')}>
              Copy code
            </Button>
          </div>
        </Card>
      )}

      <div>
        <SectionTitle
          right={
            lastUndoable ? (
              <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={() => act({ type: 'undo_score' })}>
                <Icon name="undo" className="h-4 w-4" /> Undo last
              </Button>
            ) : undefined
          }
        >
          Leaderboard
        </SectionTitle>

        {session.teams.length === 0 ? (
          <EmptyState icon="users" title="No teams yet" text="Add two or more teams: tap the Teams tab below. Four teams make a classic quiz night.">
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {DEFAULT_TEAM_NAMES.slice(0, 4).map((name, i) => (
                <Button key={name} variant="secondary" size="sm" onClick={() => act({ type: 'add_team', name, color: TEAM_COLORS[i % TEAM_COLORS.length], icon: TEAM_ICONS[i % TEAM_ICONS.length] })}>
                  + {name}
                </Button>
              ))}
            </div>
          </EmptyState>
        ) : (
          <Card className="p-3">
            <PointsLeaderboard
              teams={session.teams}
              players={session.players}
              scoringMode={session.settings.scoringMode}
              onPickTeam={(teamId) => setSheet({ open: true, teamId, playerId: null, tab: 'award' })}
              onPickPlayer={(playerId) => setSheet({ open: true, teamId: null, playerId, tab: 'award' })}
              highlightTeamId={sheet.teamId}
              highlightPlayerId={sheet.playerId}
            />
          </Card>
        )}
      </div>

      {session.teams.length > 0 && (
        <Button size="lg" variant="secondary" className="w-full" onClick={() => setSheet({ open: true, teamId: null, playerId: null, tab: 'award' })}>
          <Icon name="lightning" className="h-4 w-4" /> Award points to a team or player
        </Button>
      )}

      {session.teams.length > 0 && (
        <Button size="xl" onClick={onOpenGames}>
          <Icon name="gamepad" className="h-4 w-4" /> Choose a game
        </Button>
      )}

      {session.scoreEvents.length > 0 && (
        <Card>
          <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
            <span className="text-xs font-extrabold tracking-[0.2em] text-white/55 uppercase">Score history ({session.scoreEvents.length})</span>
            <span className="text-white/50">{showHistory ? '▲' : '▼'}</span>
          </button>
          {showHistory && (
            <ul className="thin-scroll mt-3 max-h-64 space-y-1.5 overflow-y-auto text-sm">
              {[...session.scoreEvents]
                .reverse()
                .slice(0, 60)
                .map((ev) => {
                  const p = ev.playerId ? session.players.find((x) => x.id === ev.playerId) : undefined;
                  const t = session.teams.find((x) => x.id === ev.teamId);
                  return (
                    <li key={ev.id} className={cn('flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2', ev.undone && 'opacity-45 line-through')}>
                      <span className="min-w-0">
                        <span className="font-bold">{p ? `${p.name} (player bonus)` : t?.name ?? 'Unknown team'}</span>
                        <span className="text-white/55"> · {ev.gameName ?? ev.reason}</span>
                        {ev.gameName && ev.reason && ev.reason !== ev.gameName && <span className="text-white/40"> ({ev.reason})</span>}
                      </span>
                      <span className={cn('shrink-0 font-black tabular-nums', ev.delta >= 0 ? 'text-emerald-300' : 'text-rose-300')}>
                        {ev.delta > 0 ? '+' : ''}
                        {ev.delta}
                      </span>
                    </li>
                  );
                })}
            </ul>
          )}
        </Card>
      )}

      <ScoreSheet
        open={sheet.open}
        teams={session.teams}
        scoringMode={session.settings.scoringMode}
        initialTeamId={sheet.teamId}
        initialPlayerId={sheet.playerId}
        initialTab={sheet.tab}
        recentEvents={session.scoreEvents}
        players={session.players}
        onClose={() => setSheet({ open: false, teamId: null, playerId: null })}
        act={act}
      />
    </div>
  );
}
