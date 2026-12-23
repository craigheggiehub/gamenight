import { useEffect, useMemo, useRef, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon, Icon, TeamGlyph } from './Icon';

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'cyan';
type ButtonSize = 'sm' | 'md' | 'lg' | 'xl' | 'big';

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  const variantClass = variant === 'primary' ? 'btn-primary' : variant === 'ghost' ? 'btn-ghost' : `btn-${variant}`;
  return (
    <button
      type={type}
      className={cn('btn', variantClass, size !== 'md' && `btn-${size}`, className)}
      {...rest}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------
export function Card({ className, children, onClick, style }: { className?: string; children: ReactNode; onClick?: () => void; style?: CSSProperties }) {
  return (
    <div className={cn('glass rounded-3xl p-4 sm:p-5', className)} onClick={onClick} style={style}>
      {children}
    </div>
  );
}

export function Aurora() {
  return <div className="aurora" aria-hidden="true" />;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="eyebrow">{children}</h2>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modal / bottom sheet
// ---------------------------------------------------------------------------
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.tabIndex < 0 || el.hasAttribute('disabled')) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none' && el.getClientRects().length > 0;
  });
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    if (scrollbarWidth > 0) {
      const current = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${current + scrollbarWidth}px`;
    }
    body.style.overflow = 'hidden';

    const focusDialog = () => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    };
    focusDialog();
    const focusTimer = window.setTimeout(focusDialog, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const nodes = focusableIn(dialog);
      if (nodes.length === 0) {
        e.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || active === dialog || !dialog.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
      if (previousFocus && document.contains(previousFocus)) {
        try {
          previousFocus.focus({ preventScroll: true });
        } catch {
          previousFocus.focus();
        }
      }
    };
  }, [open]);

  if (!open) return null;
  // Render at the document root so transformed/animated parents cannot trap the
  // fixed overlay below the visible phone screen.
  return createPortal(
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="glass-strong anim-slide-up flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] outline-none sm:rounded-[2rem]"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-5 pt-4 pb-3">
          <div>
            <h3 className="text-lg font-extrabold">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-white/60">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg font-bold text-white/80 hover:bg-white/20"
          >
            <Icon name="x" className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="shrink-0 border-t border-white/10 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------
export function Field({
  label,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = rest.id ?? `f-${label.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase">{label}</span>
      <input id={id} className="input" {...rest} />
      {hint && <span className="mt-1 block text-xs text-white/50">{hint}</span>}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <div className="font-bold">{label}</div>
        {description && <div className="text-sm text-white/55">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-8 w-14 shrink-0 rounded-full border transition-colors',
          checked ? 'border-transparent bg-gradient-to-r from-pink-500 to-violet-500' : 'border-white/20 bg-white/10',
        )}
      >
        <span
          className={cn(
            'absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all',
            checked ? 'left-7' : 'left-1',
          )}
        />
      </button>
    </div>
  );
}

export function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  suffix?: string;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label="Decrease"
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-xl font-black text-white disabled:opacity-30"
      >
        −
      </button>
      <div className="min-w-[5.2rem] rounded-xl border border-white/15 bg-black/30 px-2 py-2 text-center font-extrabold tabular-nums">
        {value}
        {suffix ? <span className="ml-1 text-xs font-bold text-white/55">{suffix}</span> : null}
      </div>
      <button
        type="button"
        aria-label="Increase"
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-xl font-black text-white disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap gap-2', className)} role="group">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'inline-flex min-h-[2.6rem] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors',
            value === opt.value
              ? 'border-transparent bg-gradient-to-r from-pink-500/90 to-violet-500/90 text-white shadow-lg shadow-pink-500/20'
              : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10',
          )}
        >
          {opt.icon}
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small visuals
// ---------------------------------------------------------------------------
/** Picks dark or light glyph ink so custom team colours stay readable. */
function inkFor(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return '#07101f';
  const value = parseInt(match[1], 16);
  const channels = [Math.floor(value / 65536) % 256, Math.floor(value / 256) % 256, value % 256].map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.35 ? '#07101f' : '#FFFFFF';
}

export function TeamDot({ color, icon, size = 'md' }: { color: string; icon?: string; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'h-7 w-7 rounded-[0.6rem]' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-9 w-9 rounded-xl';
  return (
    <span
      aria-hidden="true"
      className={cn('flex shrink-0 items-center justify-center shadow-lg', dim)}
      style={{
        color: inkFor(color),
        background: `linear-gradient(145deg, ${color} 0%, ${color}e6 58%, ${color}b8 100%)`,
        boxShadow: `0 4px 18px -4px ${color}aa, inset 0 1px 0 rgba(255,255,255,0.4)`,
      }}
    >
      <TeamGlyph icon={icon} />
    </span>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[0.7rem] font-bold tracking-wide text-white/80 uppercase',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('timer-bar', className)}>
      <div className="timer-bar-fill" style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </div>
  );
}

export function Confetti({ count = 70 }: { count?: number }) {
  const pieces = useMemo(() => {
    const colors = ['#EC4899', '#06B6D4', '#F59E0B', '#22C55E', '#8B5CF6', '#F8FAFC', '#FB7185'];
    return Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 2.2,
      duration: 2.8 + Math.random() * 2.6,
      color: colors[i % colors.length],
      drift: Math.round((Math.random() - 0.5) * 220),
      spin: Math.round(360 + Math.random() * 900),
      width: 7 + Math.round(Math.random() * 7),
      height: 10 + Math.round(Math.random() * 12),
      round: Math.random() > 0.6,
    }));
  }, [count]);
  return (
    <div className="confetti-layer" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.width,
            height: p.height,
            borderRadius: p.round ? '999px' : '3px',
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ['--drift-x' as any]: `${p.drift}px`,
            ['--spin' as any]: `${p.spin}deg`,
          }}
        />
      ))}
    </div>
  );
}

export function LoadingScreen({ label = 'Connecting…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <Aurora />
      <div className="flex h-20 w-20 items-center justify-center rounded-[1.6rem] border border-white/15 bg-white/8 shadow-2xl shadow-violet-700/30" aria-hidden="true">
        <Icon name="loader" className="anim-spin-slow h-10 w-10 text-amber-200" strokeWidth={2.2} />
      </div>
      <div className="text-lg font-bold text-white/80" role="status">
        {label}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, text, children }: { icon?: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-white/15 px-6 py-10 text-center">
      <div className="mb-1 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/12 bg-gradient-to-br from-white/12 to-white/4 text-amber-200 shadow-lg shadow-black/30" aria-hidden="true">
        <GameIcon icon={icon} className="h-8 w-8" />
      </div>
      <div className="text-lg font-extrabold">{title}</div>
      {text && <p className="max-w-sm text-sm text-white/60">{text}</p>}
      {children}
    </div>
  );
}
