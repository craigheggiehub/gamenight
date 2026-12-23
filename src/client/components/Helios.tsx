import { useRef, useEffect } from 'react';
import { cn } from './ui';

/** Helios sun mark: used on the front page, TV shows and clips. */
export function HeliosSun({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className={cn('helios-sun shrink-0', className)}>
      <g fill="#FFD447">
        {Array.from({ length: 12 }).map((_, i) => (
          <polygon key={i} points="32,2.5 36,20 28,20" transform={`rotate(${i * 30} 32 32)`} opacity={i % 2 ? 0.8 : 1} />
        ))}
      </g>
      <circle cx="32" cy="32" r="13" fill="#FFE88A" stroke="#B45309" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="6.5" fill="#FBBF24" />
    </svg>
  );
}

/** "Game Night brought to you by Helios" pill. */
export function HeliosBrand({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      className={cn(
        'helios-brand inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full border border-amber-300/35 bg-gradient-to-r from-amber-400/15 via-yellow-300/8 to-pink-500/15 px-4 py-1.5 shadow-lg shadow-amber-500/10 backdrop-blur',
        compact && 'px-3 py-1',
        className,
      )}
    >
      <HeliosSun size={compact ? 15 : 18} className="anim-spin-slow" />
      <span className="text-[0.6rem] font-extrabold tracking-[0.18em] text-amber-100/85 uppercase sm:text-[0.68rem]">
        Game Night brought to you by
      </span>
      <span className={cn('font-black tracking-[0.24em] text-amber-200 uppercase', compact ? 'text-xs' : 'text-sm')}>Helios</span>
    </span>
  );
}

/** A row of chased marquee bulbs. */
export function MarqueeBulbs({ count = 20, className, speed = 1.6 }: { count?: number; className?: string; speed?: number }) {
  return (
    <div className={cn('marquee-strip pointer-events-none flex items-center justify-between', className)} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="marquee-bulb"
          style={{ animationDelay: `${(i % 4) * (speed / 4)}s`, animationDuration: `${speed}s` }}
        />
      ))}
    </div>
  );
}

/**
 * Full-frame TV stage lighting: sweeping beams behind the content, chasing bulbs
 * around the edge. Purely decorative and silent; hidden motion with reduced motion.
 */
export function TvStageLights() {
  const top = 26;
  const side = 11;
  return (
    <div className="tv-stage-lights pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="tv-beam tv-beam--a" />
      <div className="tv-beam tv-beam--b" />
      <div className="tv-beam tv-beam--c" />
      <div className="tv-bulb-row absolute inset-x-3 top-1.5">
        {Array.from({ length: top }).map((_, i) => (
          <span key={i} className="marquee-bulb" style={{ animationDelay: `${(i % 4) * 0.35}s`, animationDuration: '1.5s' }} />
        ))}
      </div>
      <div className="tv-bulb-row absolute inset-x-3 bottom-1.5">
        {Array.from({ length: top }).map((_, i) => (
          <span key={i} className="marquee-bulb" style={{ animationDelay: `${((i + 2) % 4) * 0.35}s`, animationDuration: '1.5s' }} />
        ))}
      </div>
      <div className="tv-bulb-col absolute inset-y-14 left-1.5">
        {Array.from({ length: side }).map((_, i) => (
          <span key={i} className="marquee-bulb" style={{ animationDelay: `${(i % 4) * 0.35}s`, animationDuration: '1.5s' }} />
        ))}
      </div>
      <div className="tv-bulb-col absolute inset-y-14 right-1.5">
        {Array.from({ length: side }).map((_, i) => (
          <span key={i} className="marquee-bulb" style={{ animationDelay: `${((i + 2) % 4) * 0.35}s`, animationDuration: '1.5s' }} />
        ))}
      </div>
    </div>
  );
}

export type TvClipKind = 'open' | 'winner' | 'loser';

/** One queued show clip for the TV (video file plus on-screen captions). */
export interface TvClip {
  id: number;
  kind: TvClipKind;
  kicker?: string;
  title?: string;
  sub?: string;
  durationMs: number;
}

const CLIP_SRC: Record<TvClipKind, string> = {
  open: '/videos/show-open.mp4',
  winner: '/videos/winner.mp4',
  loser: '/videos/loser.mp4',
};

/** Short full-screen show clip played on the TV: opener, winner or wooden spoon. */
export function TvClipOverlay({ clip, onDone }: { clip: TvClip; onDone: () => void }) {
  const doneRef = useRef(false);
  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };
  useEffect(() => {
    doneRef.current = false;
    const timer = window.setTimeout(finish, clip.durationMs + 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip.id]);

  return (
    <div className="tv-clip-overlay" role="dialog" aria-label={clip.kind === 'open' ? 'Show opener' : clip.kind === 'winner' ? 'Winner clip' : 'Wooden spoon clip'}>
      <video
        key={clip.id}
        className="tv-clip-video"
        src={CLIP_SRC[clip.kind]}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={finish}
        onError={() => finish()}
      />
      <div className="tv-clip-live">
        <span className="tv-clip-live-dot" /> LIVE · HELIOS
      </div>
      <button type="button" className="tv-clip-skip" onClick={finish}>
        Skip ▸
      </button>
      {clip.title && (
        <div className="tv-clip-caption anim-rise">
          {clip.kicker && <div className="tv-clip-kicker">{clip.kicker}</div>}
          <div className="tv-clip-title">{clip.title}</div>
          {clip.sub && <div className="tv-clip-sub">{clip.sub}</div>}
        </div>
      )}
    </div>
  );
}

