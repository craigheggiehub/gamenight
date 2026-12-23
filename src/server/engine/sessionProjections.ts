import type {
  ControllerState,
  ControllerGameView,
  PlayerState,
  PrivateTarget,
  PublicGameView,
  PublicPlayer,
  PublicState,
  PublicTeam,
  Team,
} from '../../shared/types';
import { GAME_MAP } from '../../shared/gameCatalog';
import type { ContentStore } from '../content';
import { GAME_MODULES } from '../games';
import { roundPointsFor } from '../games/helpers';
import type { InternalSession, ViewRuntime } from './types';

/** Teams ranked with standard competition ranking (1, 1, 3, 4 for ties). */
export function rankTeamsFor(session: InternalSession): { team: Team; position: number }[] {
  const mode = session.settings.scoringMode;
  // Championship mode ranks by championship points, with the native score as a tie-breaker.
  const key = (t: Team): [number, number] => (mode === 'championship' ? [t.championshipScore, t.totalScore] : [t.totalScore, 0]);
  const sorted = [...session.teams].sort((a, b) => key(b)[0] - key(a)[0] || key(b)[1] - key(a)[1] || a.order - b.order);
  return sorted.map((team) => {
    const k = key(team).join('|');
    const position = sorted.findIndex((t) => key(t).join('|') === k) + 1;
    return { team, position };
  });
}

export function publicTeamsFor(session: InternalSession): PublicTeam[] {
  const rp = session.game ? roundPointsFor(session, session.game.id) : {};
  return rankTeamsFor(session).map(({ team, position }) => ({
    id: team.id,
    name: team.name,
    color: team.color,
    icon: team.icon,
    totalScore: team.totalScore,
    championshipScore: team.championshipScore,
    roundScore: rp[team.id] ?? 0,
    active: session.game?.activeTeamId === team.id,
    position,
    playerNames: team.playerIds.map((id) => session.players.find((p) => p.id === id)?.name).filter((n): n is string => !!n),
  }));
}

/** Player leaderboard ranked by personal bonus points (ties share a place). */
export function publicPlayersFor(session: InternalSession): PublicPlayer[] {
  const ranked = [...session.players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return ranked.map((player) => {
    const team = session.teams.find((t) => t.id === player.teamId) ?? null;
    return {
      id: player.id,
      name: player.name,
      teamId: team?.id ?? null,
      teamName: team?.name ?? null,
      teamColor: team?.color ?? null,
      teamIcon: team?.icon ?? null,
      kind: player.kind,
      points: player.points ?? 0,
      position: ranked.findIndex((p) => (p.points ?? 0) === (player.points ?? 0)) + 1,
    };
  });
}

export function buildPublicSessionState(session: InternalSession, content: ContentStore, now: number): PublicState {
  const game = session.game;
  const mod = game ? GAME_MODULES[game.gameId] : undefined;
  let gameEnvelope: PublicState['game'] = null;
  if (game && mod) {
    const rt: ViewRuntime = { session, instance: game, content };
    const view: PublicGameView = mod.publicView(rt);
    gameEnvelope = {
      gameId: game.gameId,
      name: mod.meta.name,
      icon: mod.meta.icon,
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      activeTeamId: game.activeTeamId,
      timer: game.timer,
      view,
      result: game.result,
    };
  }
  const nextStage = session.plan && session.plan.currentStage < session.plan.stages.length ? session.plan.stages[session.plan.currentStage] : null;
  return {
    role: 'public',
    serverNow: now,
    revision: session.revision,
    sessionId: session.id,
    name: session.name,
    status: session.status,
    format: session.format,
    scoringMode: session.settings.scoringMode,
    playMode: session.settings.playMode,
    teams: publicTeamsFor(session),
    players: publicPlayersFor(session),
    game: gameEnvelope,
    gameHistory: session.gameHistory.map((h) => ({ gameId: h.gameId, gameName: h.gameName, icon: h.icon, winnerTeamIds: h.result.winnerTeamIds })),
    champion: session.champion,
    plan: session.plan
      ? {
          title: session.plan.title,
          currentStage: Math.min(session.plan.currentStage, session.plan.stages.length),
          totalStages: session.plan.stages.length,
          nextGameName: nextStage ? GAME_MAP[nextStage.gameId]?.name : undefined,
        }
      : null,
    usedContentCount: session.usedContentIds.length,
  };
}

export function buildControllerSessionState(
  session: InternalSession,
  content: ContentStore,
  now: number,
  presence: { displays: number; players: number },
): ControllerState {
  const game = session.game;
  const mod = game ? GAME_MODULES[game.gameId] : undefined;
  let gameEnvelope: ControllerState['game'] = null;
  if (game && mod) {
    const rt: ViewRuntime = { session, instance: game, content };
    const view: ControllerGameView = mod.controllerView(rt);
    gameEnvelope = {
      gameId: game.gameId,
      name: mod.meta.name,
      icon: mod.meta.icon,
      phase: game.phase,
      round: game.round,
      totalRounds: game.totalRounds,
      activeTeamId: game.activeTeamId,
      timer: game.timer,
      view,
      result: game.result,
      instanceId: game.id,
      startedAt: game.startedAt,
    };
  }
  const recoverActive = session.recovery && session.recovery.expiresAt > now ? session.recovery : null;
  return {
    role: 'controller',
    serverNow: now,
    revision: session.revision,
    session: {
      id: session.id,
      code: session.code,
      pairCode: session.pairCode,
      name: session.name,
      status: session.status,
      format: session.format,
      teams: structuredClone([...session.teams].sort((a, b) => a.order - b.order)),
      players: structuredClone(session.players),
      settings: { ...session.settings },
      scoreEvents: structuredClone(session.scoreEvents.slice(-200)),
      gameHistory: structuredClone(session.gameHistory),
      usedContentIds: [...session.usedContentIds],
      plan: session.plan ? structuredClone(session.plan) : null,
      createdAt: session.createdAt,
      champion: session.champion,
      recovery: recoverActive ? { ...recoverActive } : null,
    },
    game: gameEnvelope,
    privateReveal: session.privateReveal && session.privateReveal.active ? structuredClone(session.privateReveal) : null,
    presence,
  };
}

export function buildPlayerSessionState(session: InternalSession, content: ContentStore, playerId: string, now: number): PlayerState | null {
  const player = session.players.find((p) => p.id === playerId);
  if (!player) return null;
  const team = session.teams.find((t) => t.id === player.teamId) ?? null;
  const mod = session.game ? GAME_MODULES[session.game.gameId] : undefined;
  const activeTeam = session.game?.activeTeamId ? session.teams.find((t) => t.id === session.game!.activeTeamId) : undefined;
  const playerGameView =
    session.game && mod
      ? mod.playerView
        ? mod.playerView({ session, instance: session.game, content }, player)
        : session.settings.playMode === 'all-playing'
          ? mod.publicView({ session, instance: session.game, content })
          : undefined
      : undefined;
  return {
    role: 'player',
    serverNow: now,
    revision: session.revision,
    sessionId: session.id,
    sessionName: session.name,
    playerId: player.id,
    playerName: player.name,
    team: team ? { id: team.id, name: team.name, color: team.color, icon: team.icon } : null,
    teams: publicTeamsFor(session),
    players: publicPlayersFor(session),
    points: player.points ?? 0,
    game:
      session.game && mod
        ? {
            name: mod.meta.name,
            phase: session.game.phase,
            round: session.game.round,
            totalRounds: session.game.totalRounds,
            activeTeamName: activeTeam?.name,
            playMode: session.settings.playMode,
            timer: session.game.timer,
            view: playerGameView,
          }
        : null,
    status: session.status,
    scoringMode: session.settings.scoringMode,
    playMode: session.settings.playMode,
    champion: session.champion,
  };
}

/** Checks whether a private reveal is addressed to a given player device. */
export function revealTargetsPlayer(reveal: { target: PrivateTarget } | null, player: { id: string; teamId: string | null }): boolean {
  if (!reveal) return false;
  if (reveal.target.kind === 'host') return false;
  if (reveal.target.kind === 'player') return reveal.target.id === player.id;
  if (reveal.target.kind === 'team') return !!player.teamId && reveal.target.id === player.teamId;
  return false;
}
