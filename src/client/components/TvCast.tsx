import { useState } from 'react';
import { Button } from './ui';
import { Icon } from './Icon';
import { displayUrl, prettyAddress } from './QrCode';

/**
 * Opens the TV-safe screen (public projection only) in a new tab so the host
 * can cast or mirror THAT screen to a TV without ever showing answers.
 */
export function openTvSafeScreen(code: string, pairCode: string): boolean {
  const url = displayUrl(code, pairCode);
  const win = window.open(url, '_blank');
  if (win) {
    try {
      win.opener = null;
    } catch {
      /* ignore */
    }
    return true;
  }
  return false;
}

export function TvCastCard({
  code,
  pairCode,
  tvConnected,
  onToast = () => undefined,
}: {
  code: string;
  pairCode: string;
  tvConnected: boolean;
  onToast?: (msg: string) => void;
}) {
  const url = displayUrl(code, pairCode);
  const [showManualCast, setShowManualCast] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      onToast('TV link copied.');
    } catch {
      onToast(`Copy the TV link from the box: ${prettyAddress(url)}`);
    }
  };

  const open = () => {
    const ok = openTvSafeScreen(code, pairCode);
    if (!ok) onToast('Your browser blocked the new tab. Allow pop-ups for this site, or open the TV link in a browser tab.');
  };

  return (
    <div className="rounded-2xl border border-cyan-300/30 bg-cyan-400/8 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-extrabold">
          <Icon name="tv" className="h-4 w-4 text-cyan-200" /> Cast or mirror to your TV — no spoilers
        </div>
        <span
          className={
            tvConnected
              ? 'rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[0.65rem] font-extrabold text-emerald-200'
              : 'rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[0.65rem] font-extrabold text-white/55'
          }
        >
          {tvConnected ? 'TV on' : 'TV off'}
        </span>
      </div>
      <p className="mt-1 text-xs text-white/65">
        This opens a TV-only screen. It shows public game information and never the answers. Type the TV link into your TV browser, or cast it from your phone.
      </p>
      <div className="mt-2 rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 font-mono text-xs break-all text-cyan-200">{prettyAddress(url)}</div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="cyan" size="sm" onClick={open}>
          Open TV-safe screen
        </Button>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={showManualCast}
          onClick={() => setShowManualCast((open) => !open)}
        >
          Cast from phone
        </Button>
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          Copy TV link
        </Button>
      </div>
      {showManualCast && (
        <div className="mt-2 rounded-xl border border-cyan-300/20 bg-black/25 p-2.5 text-xs text-white/75">
          <div className="font-extrabold text-cyan-100">Cast manually from your phone</div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>On your phone, open the TV-safe screen: scan the TV display QR code, or open the TV link above.</li>
            <li>Start your phone's casting or screen-mirroring software (for example Google Home, Smart View, AirPlay, Miracast or a Cast to TV app).</li>
            <li>Choose your TV, then keep the TV-safe tab on screen while you play.</li>
          </ol>
        </div>
      )}
      <p className="mt-2 text-[0.7rem] leading-snug text-amber-100/80">
        Do not mirror the host screen itself: the host screen shows hidden answers.
      </p>
    </div>
  );
}
