import { useState } from 'react';
import { joinUrl } from './QrCode';
import { cn } from './ui';
import { Icon } from './Icon';

/** Invite text for new players: short join link plus the session code. */
export function joinInviteText(code: string): string {
  return `Join my Game Night! Open ${joinUrl(code)} and pick a team. Session code: ${code}`;
}

/**
 * Share the player join link through the phone's share sheet (WhatsApp, email
 * and so on), a WhatsApp link, an email link, or copy it.
 */
export function ShareLinks({ code, className }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const text = joinInviteText(code);
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const email = `mailto:?subject=${encodeURIComponent('Join my Game Night')}&body=${encodeURIComponent(text)}`;
  const canSystemShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const share = async () => {
    try {
      await navigator.share({ title: 'Game Night', text });
    } catch {
      /* the share sheet was closed or blocked: the other buttons still work */
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {canSystemShare && (
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void share()}>
          <Icon name="share" className="h-4 w-4" /> Share…
        </button>
      )}
      <a
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-sm"
        style={{ background: '#25D366', color: '#052e16' }}
        aria-label="Share the join link on WhatsApp"
      >
        WhatsApp
      </a>
      <a href={email} className="btn btn-secondary btn-sm" aria-label="Share the join link by email">
        <Icon name="mail" className="h-4 w-4" /> Email
      </a>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copy()}>
        {copied ? <><Icon name="check" className="h-4 w-4 text-emerald-300" /> Copied</> : <><Icon name="link" className="h-4 w-4" /> Copy invite</>}
      </button>
    </div>
  );
}
