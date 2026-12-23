import { useEffect, useState } from 'react';
import type { AckResult } from '../lib/socket';
import { Button } from '../components/ui';
import { Icon } from '../components/Icon';

type Step = 'confirm' | 'view' | 'paused' | 'hiding' | 'done' | 'error';

/**
 * Pass-and-play private mode. This screen deliberately looks different from the
 * host controls, and it never shows the prompt until the recipient confirms.
 * Leaving the app (tab hidden / phone locked) hides the prompt again.
 */
export function PlayerModeOverlay({
  revealId,
  title,
  prompt,
  note,
  targetLabel,
  onHide,
  onDone,
}: {
  revealId: string;
  title: string;
  prompt: string;
  note?: string;
  targetLabel: string;
  onHide: () => Promise<AckResult>;
  onDone: () => void;
}) {
  const [step, setStep] = useState<Step>('confirm');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStep('confirm');
    setError(null);
  }, [revealId]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setStep((current) => (current === 'view' ? 'paused' : current));
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onVisibility);
    };
  }, []);

  const hide = async () => {
    setError(null);
    setStep('hiding');
    const res = await onHide();
    if (res.ok) {
      setStep('done');
    } else {
      setError(res.error ?? 'Could not hide the prompt. Try again.');
      setStep('error');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#070B1C]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_0%,rgba(124,58,237,0.35),transparent_70%)]" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-5 pb-8">
        <div className="flex items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[0.68rem] font-extrabold tracking-[0.2em] text-amber-100 uppercase">
            <Icon name="lock" className="h-3 w-3" /> Private mode
          </span>
        </div>
        <p className="mt-1 text-center text-[0.68rem] font-bold tracking-wide text-white/40 uppercase">Not the host screen · host controls are hidden</p>

        <div className="flex flex-1 flex-col justify-center py-6">
          {step === 'confirm' && (
            <div className="anim-pop space-y-5 text-center" role="dialog" aria-label="Pass the phone">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] border border-pink-300/25 bg-gradient-to-br from-pink-500/25 via-violet-500/20 to-cyan-400/15 text-amber-100 shadow-2xl shadow-violet-700/25" aria-hidden="true">
                <Icon name="phone" className="h-12 w-12" strokeWidth={1.7} />
              </div>
              <h1 className="text-3xl leading-tight font-black">{targetLabel}</h1>
              <p className="text-lg font-bold text-white/75">Only the person meant to see this should look at the screen.</p>
              <p className="text-sm text-white/50">The secret is hidden until you tap the button below.</p>
              <Button size="big" onClick={() => setStep('view')}>
                <Icon name="eye" className="h-5 w-5" /> I'm Ready — Show My Prompt
              </Button>
            </div>
          )}

          {step === 'view' && (
            <div className="anim-pop space-y-5">
              <div className="text-center">
                <div className="text-xs font-extrabold tracking-[0.22em] text-cyan-200 uppercase">{title}</div>
              </div>
              <div className="glass rounded-[2rem] border-2 border-pink-400/40 p-6 text-center shadow-2xl shadow-pink-500/20">
                <div className="text-3xl leading-snug font-black break-words sm:text-4xl">{prompt}</div>
              </div>
              {note && <p className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center text-sm text-white/70">{note}</p>}
              <Button size="big" variant="cyan" onClick={() => void hide()}>
                <Icon name="eyeOff" className="h-5 w-5" /> Hide My Prompt
              </Button>
              <p className="text-center text-xs text-white/40">The prompt hides by itself if you leave the app or lock the phone.</p>
            </div>
          )}

          {step === 'paused' && (
            <div className="anim-pop space-y-5 text-center">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] border border-white/12 bg-white/6 text-amber-100" aria-hidden="true">
                <Icon name="eyeOff" className="h-12 w-12" strokeWidth={1.7} />
              </div>
              <h2 className="text-2xl font-black">Prompt hidden</h2>
              <p className="text-white/70">You left the app, so the secret was covered again. Show it only when the right person is holding the phone.</p>
              <Button size="big" onClick={() => setStep('view')}>
                Show My Prompt Again
              </Button>
              <Button size="lg" variant="secondary" className="w-full" onClick={() => void hide()}>
                Hide & Return the Phone
              </Button>
            </div>
          )}

          {step === 'hiding' && (
            <div className="space-y-3 text-center" role="status">
              <div className="anim-pulse-soft mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border border-white/12 bg-white/6 text-amber-100" aria-hidden="true">
                <Icon name="eyeOff" className="h-9 w-9" />
              </div>
              <p className="font-bold text-white/70">Hiding the prompt…</p>
            </div>
          )}

          {step === 'done' && (
            <div className="anim-pop space-y-5 text-center">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] border border-emerald-300/25 bg-gradient-to-br from-emerald-400/25 to-cyan-400/10 text-emerald-200 shadow-2xl shadow-emerald-700/20" aria-hidden="true">
                <Icon name="check" className="h-12 w-12" strokeWidth={2.4} />
              </div>
              <h2 className="text-3xl leading-tight font-black">Prompt Hidden.</h2>
              <p className="text-lg font-bold text-white/75">Return the phone to the host.</p>
              <p className="text-sm text-white/50">The host will continue the game from the controller screen.</p>
              <Button size="big" variant="success" onClick={onDone}>
                Done — I've Handed It Back
              </Button>
            </div>
          )}

          {step === 'error' && (
            <div className="anim-pop space-y-4 text-center" role="alert">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border border-amber-300/30 bg-amber-400/10 text-amber-200" aria-hidden="true">
                <Icon name="warning" className="h-9 w-9" />
              </div>
              <h2 className="text-2xl font-black">The prompt could not be hidden</h2>
              <p className="text-white/70">{error}</p>
              <Button size="xl" onClick={() => void hide()}>
                Try Again
              </Button>
              <Button size="lg" variant="secondary" className="w-full" onClick={onDone}>
                Close This Screen
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
