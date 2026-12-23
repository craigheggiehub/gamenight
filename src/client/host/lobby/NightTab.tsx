import { useEffect, useState } from 'react';
import {
  FORMAT_INFO,
  PLAY_MODE_INFO,
  SCORING_MODE_INFO,
  type ControllerState,
  type DifficultyPref,
  type GameplayFormat,
  type PhysicalPref,
  type PlayMode,
  type ScoringMode,
} from '../../../shared/types';
import { Button, Card, SectionTitle, Segmented, Stepper, Toggle } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ConfirmModal, formatRecoveryTime, type ActFn } from './shared';

const DIFFICULTY_OPTIONS: { value: DifficultyPref; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
  { value: 'mixed', label: 'Mixed' },
];

const FORMATS: GameplayFormat[] = ['teams', 'individual', 'coop', 'quick', 'mixed'];

// ---------------------------------------------------------------------------
// Smart Night + settings tab
// ---------------------------------------------------------------------------
export function NightTab({
  state,
  act,
  onToast,
}: {
  state: ControllerState;
  act: ActFn;
  onToast: (msg: string) => void;
}) {
  const { session } = state;
  const s = session.settings;
  const [minutes, setMinutes] = useState<number>(60);
  const [random, setRandom] = useState(false);
  const [nameDraft, setNameDraft] = useState(session.name);
  const [confirm, setConfirm] = useState<'reset_scores' | 'reset_content' | 'end' | null>(null);
  const [building, setBuilding] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setNameDraft(session.name);
  }, [session.name]);
  useEffect(() => {
    if (!session.recovery) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session.recovery]);

  const setSettings = (patch: Partial<typeof s>) => act({ type: 'update_settings', settings: patch });

  const copyRecovery = async () => {
    if (!session.recovery) return;
    try {
      await navigator.clipboard.writeText(session.recovery.code);
      onToast('Recovery code copied.');
    } catch {
      onToast('Could not copy automatically. Copy it from the box instead.');
    }
  };

  const buildNight = async () => {
    setBuilding(true);
    const res = await act({ type: 'start_plan', minutes, random });
    setBuilding(false);
    if (res.ok) onToast('Smart Game Night is ready. First game starting…');
  };

  const recoveryLeft = session.recovery ? Math.max(0, Math.floor((session.recovery.expiresAt - (now + 0)) / 1000)) : 0;

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-14 -left-10 h-40 w-40 rounded-full bg-violet-500/30 blur-3xl" aria-hidden="true" />
        <SectionTitle><span className="inline-flex items-center gap-1.5"><Icon name="sparkles" className="h-4 w-4 text-amber-200" /> Smart Game Night</span></SectionTitle>
        <p className="text-sm text-white/70">Let Game Night plan the whole evening: a balanced mix of games, introductions, transitions and a Final Showdown, with your teams and scores carried through.</p>
        <div className="mt-3">
          <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">How long is your night?</div>
          <Segmented
            options={[
              { value: '30', label: '30 min' },
              { value: '45', label: '45 min' },
              { value: '60', label: '60 min' },
              { value: '90', label: '90 min' },
            ]}
            value={String(minutes)}
            onChange={(v) => setMinutes(Number(v))}
          />
        </div>
        <div className="mt-2">
          <Toggle label="Surprise order" description="Shuffle the middle games. Quiz Night still opens and Final Showdown still closes." checked={random} onChange={setRandom} />
        </div>
        <Button size="xl" className="mt-2" onClick={buildNight} disabled={building || session.teams.length === 0}>
          {building ? 'Building your night…' : <><Icon name="sparkles" className="h-4 w-4" /> Surprise Me: {minutes} Minutes</>}
        </Button>
        {session.teams.length === 0 && <p className="mt-2 text-sm font-semibold text-amber-200">Add at least one team first.</p>}
      </Card>

      <Card>
        <SectionTitle>Session</SectionTitle>
        <div className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (nameDraft.trim()) void act({ type: 'rename_session', name: nameDraft.trim() });
            }}
          >
            <input className="input" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={40} aria-label="Session name" />
            <Button type="submit" variant="secondary" disabled={!nameDraft.trim() || nameDraft.trim() === session.name}>
              Save
            </Button>
          </form>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Gameplay format</div>
            <Segmented
              options={FORMATS.map((f) => ({ value: f, label: FORMAT_INFO[f].short }))}
              value={session.format}
              onChange={(v) => act({ type: 'set_format', format: v })}
            />
            <p className="mt-1.5 text-xs text-white/50">{FORMAT_INFO[session.format].description}</p>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Gameplay</SectionTitle>
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Play mode</div>
            <Segmented
              options={[
                { value: 'controller', label: PLAY_MODE_INFO.controller.label },
                { value: 'all-playing', label: PLAY_MODE_INFO['all-playing'].label },
              ]}
              value={s.playMode}
              onChange={(v) => setSettings({ playMode: v as PlayMode })}
            />
            <p className="mt-1.5 text-xs text-white/50">{PLAY_MODE_INFO[s.playMode].description}</p>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Scoring mode</div>
            <Segmented
              options={[
                { value: 'championship', label: 'Championship' },
                { value: 'native', label: 'Native points' },
              ]}
              value={s.scoringMode}
              onChange={(v) => setSettings({ scoringMode: v as ScoringMode })}
            />
            <p className="mt-1.5 text-xs text-white/50">{SCORING_MODE_INFO[s.scoringMode].description}</p>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Difficulty (new games start with this)</div>
            <Segmented options={DIFFICULTY_OPTIONS} value={s.difficulty} onChange={(v) => setSettings({ difficulty: v })} />
          </div>
          <Toggle label="Family-friendly content" description="Only show content marked suitable for all ages." checked={s.familyFriendly} onChange={(v) => setSettings({ familyFriendly: v })} />
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Physical activity</div>
            <Segmented
              options={[
                { value: 'all', label: 'Everything' },
                { value: 'low', label: 'Gentle only' },
              ]}
              value={s.physical}
              onChange={(v) => setSettings({ physical: v as PhysicalPref })}
            />
            <p className="mt-1.5 text-xs text-white/50">Gentle hides active physical games like Sound Effects Charades from the library.</p>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-extrabold tracking-wide text-white/55 uppercase">Turn order</div>
            <Segmented
              options={[
                { value: 'rotate', label: 'Strict rotation' },
                { value: 'random', label: 'Random each round' },
              ]}
              value={s.teamOrder}
              onChange={(v) => setSettings({ teamOrder: v as 'rotate' | 'random' })}
            />
            <p className="mt-1.5 text-xs text-white/50">Rotation never favours a team: every team gets the same number of turns, and nobody gets the last turn twice in a row.</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-bold">Default timer</div>
              <div className="text-xs text-white/50">Used for new games and question timers.</div>
            </div>
            <Stepper value={s.defaultTimerSeconds} min={5} max={180} step={5} suffix="s" onChange={(v) => setSettings({ defaultTimerSeconds: v })} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-bold">Default rounds</div>
              <div className="text-xs text-white/50">Used when you open a game.</div>
            </div>
            <Stepper value={s.rounds} min={1} max={20} onChange={(v) => setSettings({ rounds: v })} />
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Host recovery & session data</SectionTitle>
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
            <div className="font-bold">Move host control to another phone</div>
            <p className="mt-1 text-xs text-white/55">
              A recovery code is ready from the start. Enter it on the new phone (Home → Recover host). This phone loses host control immediately. The public session code alone can never take over as host. Codes last for the night (24 hours), are single use, and you can make a new one at any time.
            </p>
            {session.recovery ? (
              <div className="mt-3 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-center">
                <div className="text-xs font-bold tracking-widest text-amber-200 uppercase">Recovery code</div>
                <div className="mt-1 font-mono text-3xl font-black tracking-[0.18em] text-white">{session.recovery.code}</div>
                <div className="mt-1 text-xs text-white/60">{formatRecoveryTime(recoveryLeft)} · single use</div>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void copyRecovery()}>
                    Copy code
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => act({ type: 'create_recovery' })}>
                    Create a new code
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="secondary" className="mt-2" onClick={() => act({ type: 'create_recovery' })}>
                <Icon name="key" className="h-4 w-4" /> Create recovery code
              </Button>
            )}
          </div>
          <p className="text-xs text-white/50">
            {session.usedContentIds.length} content item{session.usedContentIds.length === 1 ? '' : 's'} served this session. Questions repeat only after a pool runs out.
          </p>
          <div className="grid gap-2">
            <Button
              variant="secondary"
              onClick={() => act({ type: 'reset_content' })}
            >
              Reset unused questions
            </Button>
            <Button variant="secondary" onClick={() => setConfirm('reset_scores')}>
              Reset scores & game history…
            </Button>
            <Button variant="secondary" onClick={() => setConfirm('end')}>
              End the night…
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmModal
        open={confirm === 'reset_scores'}
        title="Reset scores?"
        text="This sets every team back to 0, clears the score history and game history, and cannot be undone."
        confirmLabel="Reset scores"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          void act({ type: 'reset_scores' });
          onToast('Scores and game history were reset.');
        }}
      />
      <ConfirmModal
        open={confirm === 'end'}
        title="End the night?"
        text="This crowns tonight's champion on the TV and closes the session for players. You can reopen it from the host panel if you change your mind."
        confirmLabel="End the night"
        onClose={() => setConfirm(null)}
        onConfirm={() => act({ type: 'end_session' })}
      />
    </div>
  );
}
