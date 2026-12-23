import { NavLink, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { cn } from './ui';

const PAGES: { to: string; label: string; icon: IconName; hint: string }[] = [
  { to: '/', label: 'Home', icon: 'home', hint: 'Front page' },
  { to: '/host', label: 'Host', icon: 'play', hint: 'Run the game night' },
  { to: '/setup', label: 'Setup', icon: 'sparkles', hint: 'Create a night or edit teams' },
  { to: '/join', label: 'Join', icon: 'phone', hint: 'Player phone' },
  { to: '/display', label: 'TV', icon: 'tv', hint: 'TV display' },
  { to: '/info', label: 'Info', icon: 'info', hint: 'How it works' },
];

/** Shared page bar so every main area is one tap away. */
export function SiteNav({ className }: { className?: string }) {
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Pages"
      className={cn('grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-black/25 p-1.5 backdrop-blur-sm sm:grid-cols-6', className)}
    >
      {PAGES.map((page) => {
        const active = page.to === '/' ? pathname === '/' : pathname === page.to || pathname.startsWith(`${page.to}/`);
        return (
          <NavLink
            key={page.to}
            to={page.to}
            title={page.hint}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-[2.4rem] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold whitespace-nowrap transition-colors',
              active ? 'bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg shadow-pink-500/20' : 'text-white/65 hover:bg-white/8 hover:text-white',
            )}
          >
            <Icon name={page.icon} className="h-4 w-4 shrink-0" /> {page.label}
          </NavLink>
        );
      })}
    </nav>
  );
}
