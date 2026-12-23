import type { ReactNode } from 'react';
import { cn } from './ui';

/**
 * One premium line-icon family for the whole app. All icons share a 24px grid,
 * rounded caps and a soft two-tone fill so they match the Helios look.
 */
export type IconName =
  | 'home'
  | 'mic'
  | 'sparkles'
  | 'info'
  | 'settings'
  | 'play'
  | 'pause'
  | 'stop'
  | 'arrowRight'
  | 'arrowLeft'
  | 'arrowUpRight'
  | 'arrowUp'
  | 'arrowDown'
  | 'undo'
  | 'lightning'
  | 'volume'
  | 'volumeLow'
  | 'mute'
  | 'music'
  | 'bell'
  | 'copy'
  | 'link'
  | 'mail'
  | 'share'
  | 'refresh'
  | 'gamepad'
  | 'phone'
  | 'phoneHandset'
  | 'tv'
  | 'user'
  | 'child'
  | 'users'
  | 'lock'
  | 'eye'
  | 'eyeOff'
  | 'key'
  | 'check'
  | 'x'
  | 'warning'
  | 'flag'
  | 'book'
  | 'clock'
  | 'pencil'
  | 'send'
  | 'bulb'
  | 'theatre'
  | 'speaker'
  | 'statue'
  | 'write'
  | 'timer'
  | 'grid'
  | 'shapes'
  | 'smile'
  | 'calendar'
  | 'scales'
  | 'chart'
  | 'trophy'
  | 'crown'
  | 'loader'
  | 'fullscreen'
  | 'message';

const ICONS: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5M9.5 20v-5.5h5V20" fill="currentColor" fillOpacity=".12" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" fillOpacity=".12" />
      <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M8.5 21h7" />
    </>
  ),
  sparkles: (
    <>
      <path d="M10.5 3 12.2 7.5 16.8 9.2 12.2 10.9 10.5 15.4 8.8 10.9 4.2 9.2 8.8 7.5 10.5 3Z" fill="currentColor" fillOpacity=".14" />
      <path d="M18.2 14.4l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2ZM5.2 17.3l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5.5-1.2Z" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".08" />
      <path d="M12 11v5.2" />
      <circle cx="12" cy="7.8" r=".7" fill="currentColor" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
  play: <path d="M7.5 4.8v14.4a1 1 0 0 0 1.5.9l11.3-7.2a1 1 0 0 0 0-1.8L9 3.9a1 1 0 0 0-1.5.9Z" fill="currentColor" fillOpacity=".16" />,
  pause: (
    <>
      <rect x="6" y="4.5" width="4" height="15" rx="1.4" fill="currentColor" fillOpacity=".16" />
      <rect x="14" y="4.5" width="4" height="15" rx="1.4" fill="currentColor" fillOpacity=".16" />
    </>
  ),
  stop: <rect x="5.5" y="5.5" width="13" height="13" rx="2.4" fill="currentColor" fillOpacity=".16" />,
  arrowRight: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  arrowLeft: <path d="M19.5 12h-15M10.5 6l-6 6 6 6" />,
  arrowUpRight: <path d="M7 17 17 7M8 7h9v9" />,
  arrowUp: <path d="M12 19.5v-15M6 10.5l6-6 6 6" />,
  arrowDown: <path d="M12 4.5v15M6 13.5l6 6 6-6" />,
  undo: <path d="M4.5 9.5h10a5.5 5.5 0 0 1 0 11H9M9 4.5l-5 5 5 5" />,
  lightning: <path d="M13.2 2.5 4.8 13.2h5.6l-.8 8.3 8.6-11h-5.6l.6-8Z" fill="currentColor" fillOpacity=".16" />,
  volume: (
    <>
      <path d="M3.5 9.3h3.2L11 5.4a.8.8 0 0 1 1.3.6v12a.8.8 0 0 1-1.3.6l-4.3-3.9H3.5a1 1 0 0 1-1-1v-3.4a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity=".14" />
      <path d="M15.8 8.5a5 5 0 0 1 0 7M18.6 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  volumeLow: (
    <>
      <path d="M3.5 9.3h3.2L11 5.4a.8.8 0 0 1 1.3.6v12a.8.8 0 0 1-1.3.6l-4.3-3.9H3.5a1 1 0 0 1-1-1v-3.4a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity=".14" />
      <path d="M15.8 8.5a5 5 0 0 1 0 7" />
    </>
  ),
  mute: (
    <>
      <path d="M3.5 9.3h3.2L11 5.4a.8.8 0 0 1 1.3.6v12a.8.8 0 0 1-1.3.6l-4.3-3.9H3.5a1 1 0 0 1-1-1v-3.4a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity=".14" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5.8l10-2.2v12" />
      <circle cx="6.5" cy="18" r="2.5" fill="currentColor" fillOpacity=".14" />
      <circle cx="16.5" cy="15.6" r="2.5" fill="currentColor" fillOpacity=".14" />
    </>
  ),
  bell: (
    <>
      <path d="M18 9a6 6 0 0 0-12 0c0 5-2 6.5-2 6.5h16S18 14 18 9Z" fill="currentColor" fillOpacity=".12" />
      <path d="M10 19a2.2 2.2 0 0 0 4 0M12 3v1.2" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="12" rx="2.4" fill="currentColor" fillOpacity=".1" />
      <path d="M15.5 5.5v-.6A1.9 1.9 0 0 0 13.6 3H5.4A1.9 1.9 0 0 0 3.5 4.9v9.4a1.9 1.9 0 0 0 1.9 1.9h.6" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a4.6 4.6 0 0 0 6.5.4l2.8-2.8a4.6 4.6 0 0 0-6.5-6.5L11.4 5.5" />
      <path d="M14 11a4.6 4.6 0 0 0-6.5-.4l-2.8 2.8a4.6 4.6 0 0 0 6.5 6.5l1.4-1.4" />
    </>
  ),
  mail: (
    <>
      <rect x="2.8" y="5" width="18.4" height="14" rx="2.6" fill="currentColor" fillOpacity=".1" />
      <path d="m3.8 7 8.2 6 8.2-6" />
    </>
  ),
  share: <path d="M12 15V3.5M8 7.2l4-3.9 4 3.9M5 12.5v6.8A2.2 2.2 0 0 0 7.2 21.5h9.6a2.2 2.2 0 0 0 2.2-2.2v-6.8" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5" />,
  gamepad: (
    <>
      <path d="M7.5 7.5h9a4.5 4.5 0 0 1 4.4 5.4l-.8 4a2.6 2.6 0 0 1-4.5 1.2l-1.4-1.6h-4.4l-1.4 1.6a2.6 2.6 0 0 1-4.5-1.2l-.8-4A4.5 4.5 0 0 1 7.5 7.5Z" fill="currentColor" fillOpacity=".1" />
      <path d="M7.5 10.5v3M6 12h3" />
      <circle cx="15.5" cy="11.2" r=".8" fill="currentColor" />
      <circle cx="17.8" cy="13.4" r=".8" fill="currentColor" />
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.8" fill="currentColor" fillOpacity=".1" />
      <path d="M10.5 5.5h3M11 18.6h2" />
    </>
  ),
  phoneHandset: (
    <>
      <path d="M4.2 4.8 6.6 3a1.4 1.4 0 0 1 1.9.4l1.8 2.8a1.4 1.4 0 0 1-.2 1.8l-1.2 1a11.8 11.8 0 0 0 5.1 5.1l1-1.2a1.4 1.4 0 0 1 1.8-.2l2.8 1.8a1.4 1.4 0 0 1 .4 1.9l-1.8 2.4a2 2 0 0 1-2 1C10.3 20 4 13.7 3.2 6.8a2 2 0 0 1 1-2Z" fill="currentColor" fillOpacity=".12" />
      <path d="M15 4.5a5.5 5.5 0 0 1 4.5 4.5M15.5 8a2.5 2.5 0 0 1 1.5 1.5" opacity=".65" />
    </>
  ),
  tv: (
    <>
      <rect x="2.5" y="4.5" width="19" height="12.5" rx="2.6" fill="currentColor" fillOpacity=".1" />
      <path d="M8 20.5h8M12 17v3.5M8 10.5l4-3 4 3" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" fill="currentColor" fillOpacity=".12" />
      <path d="M4.8 20.2c.4-3.7 3.2-6 7.2-6s6.8 2.3 7.2 6" />
    </>
  ),
  child: (
    <>
      <circle cx="12" cy="8.6" r="3.3" fill="currentColor" fillOpacity=".12" />
      <path d="M12 5.3c.2-1.2 1-1.9 2-2M7.8 20.2c.3-3.3 1.8-5.2 4.2-5.2s3.9 1.9 4.2 5.2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" fill="currentColor" fillOpacity=".12" />
      <path d="M2.8 19.5c.3-3.2 2.7-5.2 6.2-5.2s5.9 2 6.2 5.2M15.5 5.2a3.2 3.2 0 0 1 0 6.1M17.5 14.6c2.2.5 3.6 2.2 3.8 4.9" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="10.5" rx="2.6" fill="currentColor" fillOpacity=".12" />
      <path d="M8 10V7.2a4 4 0 0 1 8 0V10M12 14.2v2.4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" fill="currentColor" fillOpacity=".1" />
      <circle cx="12" cy="12" r="2.9" fill="currentColor" fillOpacity=".2" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M10.6 6a10.8 10.8 0 0 1 1.4-.1c6 0 9.5 6.1 9.5 6.1a16 16 0 0 1-2.7 3.5M6.4 6.9C3.9 8.7 2.5 12 2.5 12s3.5 6.2 9.5 6.2c1.6 0 3-.4 4.3-1.1M3 3l18 18" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4.2" fill="currentColor" fillOpacity=".12" />
      <path d="M11 12 20 3M16.5 6.5 19 9M14 9l2 2" />
    </>
  ),
  check: <path d="M4.5 12.5l5 5 10-11" />,
  x: <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  warning: (
    <>
      <path d="M10.3 3.8 2.6 17.2A1.8 1.8 0 0 0 4.2 20h15.6a1.8 1.8 0 0 0 1.6-2.8L13.7 3.8a2 2 0 0 0-3.4 0Z" fill="currentColor" fillOpacity=".12" />
      <path d="M12 9v4.5" />
      <circle cx="12" cy="16.8" r=".6" fill="currentColor" />
    </>
  ),
  flag: (
    <>
      <path d="M5.5 21V4" />
      <path d="M5.5 4.5h11.2l-2 3.8 2 3.7H5.5" fill="currentColor" fillOpacity=".14" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.2C10.3 4.8 7.8 4.3 4.5 4.5v13.7c3.3-.2 5.8.3 7.5 1.7 1.7-1.4 4.2-1.9 7.5-1.7V4.5c-3.3-.2-5.8.3-7.5 1.7Z" fill="currentColor" fillOpacity=".1" />
      <path d="M12 6.2V20" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".08" />
      <path d="M12 7v5.3l3.4 2" />
    </>
  ),
  pencil: (
    <>
      <path d="M4 20l1-4L16.2 4.8a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" fill="currentColor" fillOpacity=".12" />
      <path d="M14.5 6.5l3 3" />
    </>
  ),
  send: <path d="M21.5 2.5 10.8 13.2M21.5 2.5l-6.7 19-4-8.3-8.3-4 19-6.7Z" fill="currentColor" fillOpacity=".1" />,
  bulb: (
    <>
      <path d="M8.3 14.6a6.2 6.2 0 1 1 7.4 0c-.5.4-.7 1-.7 1.7V18H9v-1.7c0-.7-.2-1.3-.7-1.7Z" fill="currentColor" fillOpacity=".12" />
      <path d="M9.5 21h5M12 6.7v2.1M9.2 8.7l1.2 1.2M14.8 8.7l-1.2 1.2M3.8 4.5l1 1M20.2 4.5l-1 1" />
    </>
  ),
  theatre: (
    <>
      <path d="M2.8 5c2.3-.7 4.7-.7 7 0v5.2c0 2.6-1.5 4.6-3.5 5.6-2-1-3.5-3-3.5-5.6V5Z" fill="currentColor" fillOpacity=".12" />
      <path d="M4.5 8.2h.01M8 8.2h.01M4.8 11.4c.7.7 1.4.9 2.2.9" />
      <path d="M14.2 8.8c2.3-.7 4.7-.7 7 0v5.2c0 2.6-1.5 4.6-3.5 5.6-2-1-3.5-3-3.5-5.6V8.8Z" />
      <path d="M16 14.8c.7-.6 1.4-.6 2.2 0M16 11.9h.01M19.4 11.9h.01" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.5h3l4.2-3.6a.8.8 0 0 1 1.3.6v11a.8.8 0 0 1-1.3.6L7 14.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity=".14" />
      <path d="M16 8.5a5 5 0 0 1 0 7M18.7 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  statue: (
    <>
      <circle cx="12" cy="6.5" r="3.2" fill="currentColor" fillOpacity=".12" />
      <path d="M6 14.5c.3-2.6 2.7-4.4 6-4.4s5.7 1.8 6 4.4v2H6v-2Z" fill="currentColor" fillOpacity=".12" />
      <path d="M8.5 16.5v3.7M15.5 16.5v3.7M5 20.2h14" />
    </>
  ),
  write: (
    <>
      <path d="M5.5 3.5h9l4 4v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5h-.5Z" fill="currentColor" fillOpacity=".12" />
      <path d="M14.5 3.5V8h4.5M8 12h6M8 15.5h4" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.5" r="7.2" fill="currentColor" fillOpacity=".1" />
      <path d="M12 13.5V9.2M12 2.8v2M9.6 3h4.8M18.3 7.2l1.4-1.4M5.7 7.2 4.3 5.8" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" fill="currentColor" fillOpacity=".12" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" fill="currentColor" fillOpacity=".12" />
    </>
  ),
  shapes: (
    <>
      <circle cx="7" cy="7" r="3.2" />
      <rect x="14.2" y="3.8" width="6" height="6" rx="1.4" transform="rotate(45 17.2 6.8)" fill="currentColor" fillOpacity=".12" />
      <rect x="3.8" y="14" width="6.4" height="6.4" rx="1.5" />
      <path d="M17.2 14 20.5 19.8h-6.6L17.2 14Z" fill="currentColor" fillOpacity=".12" />
    </>
  ),
  smile: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".08" />
      <path d="M8.2 9.4h.01M15.8 9.4h.01" strokeWidth="2.6" />
      <path d="M8 14.3c1 1.7 2.4 2.5 4 2.5s3-.8 4-2.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.8" fill="currentColor" fillOpacity=".1" />
      <path d="M3.5 9.8h17M8 3v3.5M16 3v3.5" />
      <path d="M7.5 13.5h2M14.5 13.5h2M7.5 17h2M14.5 17h2" strokeWidth="1.7" />
    </>
  ),
  scales: (
    <>
      <path d="M12 3.5v17M7 20.5h10M4.5 7.5h15" />
      <path d="M4.5 7.5 2 14h5L4.5 7.5ZM19.5 7.5 17 14h5l-2.5-6.5Z" fill="currentColor" fillOpacity=".12" />
      <path d="M2 14a2.5 2.5 0 0 0 5 0M17 14a2.5 2.5 0 0 0 5 0" />
    </>
  ),
  chart: (
    <>
      <path d="M4 4v16h16" />
      <rect x="7.2" y="13" width="3" height="4.2" rx="1" fill="currentColor" />
      <rect x="12.2" y="10" width="3" height="7.2" rx="1" fill="currentColor" fillOpacity=".55" />
      <rect x="17.2" y="6.8" width="3" height="10.4" rx="1" fill="currentColor" fillOpacity=".28" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Z" fill="currentColor" fillOpacity=".14" />
      <path d="M8 5.5H5.2v1.8a3 3 0 0 0 3 3M16 5.5h2.8v1.8a3 3 0 0 1-3 3M12 12.5v4M8.5 20.5h7M9.5 20.5c0-2.3 1-4 2.5-4s2.5 1.7 2.5 4" />
    </>
  ),
  crown: (
    <>
      <path d="M4 8l4.2 3.2L12 5l3.8 6.2L20 8l-1.6 9.5H5.6L4 8Z" fill="currentColor" fillOpacity=".14" />
      <path d="M5.6 20.5h12.8" />
    </>
  ),
  loader: <path d="M12 3a9 9 0 1 0 9 9" />,
  fullscreen: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  message: (
    <>
      <path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7.5L7 21v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5Z" fill="currentColor" fillOpacity=".1" />
      <path d="M7 10h10M7 13.5h6" />
    </>
  ),
};

export function Icon({
  name,
  className,
  strokeWidth = 1.9,
}: {
  name: IconName;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('inline-block h-5 w-5 shrink-0', className)}
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

/** Maps the emoji icon codes from the game catalogue to the premium icon set. */
const GAME_ICONS: Record<string, IconName> = {
  '🧠': 'bulb',
  '🎭': 'theatre',
  '☎': 'phoneHandset',
  '🔊': 'speaker',
  '🗿': 'statue',
  '✍': 'write',
  '⏱': 'timer',
  '🗂': 'grid',
  '🧩': 'shapes',
  '😎': 'smile',
  '📅': 'calendar',
  '🤯': 'scales',
  '📈': 'chart',
  '🏆': 'trophy',
  '👥': 'users',
  '🏅': 'trophy',
  '✨': 'sparkles',
  '🎄': 'sparkles',
  '🎲': 'sparkles',
  '🙋': 'user',
  '📝': 'write',
  '📞': 'phoneHandset',
  '🎤': 'mic',
  '🎬': 'play',
  '🥁': 'sparkles',
  '🔎': 'eye',
  '⚡': 'lightning',
  '💰': 'crown',
  '📱': 'phone',
  '📺': 'tv',
  '🔒': 'lock',
  '👀': 'eye',
  '🙈': 'eyeOff',
  '🔑': 'key',
  '🎉': 'sparkles',
  '❓': 'info',
};

export function GameIcon({ icon, className }: { icon?: string; className?: string }) {
  const clean = (icon ?? '').replace(/\uFE0F/g, '');
  const mapped = GAME_ICONS[clean] ?? GAME_ICONS[icon ?? ''];
  const name: IconName = mapped ?? (clean in ICONS ? (clean as IconName) : 'gamepad');
  return <Icon name={name} className={cn('h-[1.15em] w-[1.15em]', className)} />;
}

/** Maps the stored team symbols to crisp vector glyphs (old saved sessions still work). */
const TEAM_GLYPHS: Record<string, ReactNode> = {
  '★': <path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.3L12 17l-5.7 3 1.2-6.3L2.8 9.3l6.4-.8z" />,
  '◆': <path d="M12 2.5 21.5 12 12 21.5 2.5 12z" />,
  '▲': <path d="M12 3.2 21.7 20H2.3z" />,
  '●': <circle cx="12" cy="12" r="9" />,
  '■': <rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3.6" />,
  '♥': <path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.3a4.7 4.7 0 0 1 8.5 2.9c0 6.2-8.5 11.3-8.5 11.3z" />,
  '♣': (
    <>
      <circle cx="12" cy="7.5" r="3.8" />
      <circle cx="7.2" cy="13.5" r="3.6" />
      <circle cx="16.8" cy="13.5" r="3.6" />
      <path d="M11 12h2l1 8.5h-4z" />
    </>
  ),
  '✦': <path d="M12 2.5c.8 5 3.7 8 8.7 9.5-5 1.5-7.9 4.5-8.7 9.5-.8-5-3.7-8-8.7-9.5 5-1.5 7.9-4.5 8.7-9.5z" />,
  '☀': (
    <>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M18.9 5.1l-1.7 1.7M6.8 17.2l-1.7 1.7" />
    </>
  ),
  '☾': <path d="M19.5 15.2A8.4 8.4 0 0 1 8.8 4.5a8.6 8.6 0 1 0 10.7 10.7z" />,
  '☆': <path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.3L12 17l-5.7 3 1.2-6.3L2.8 9.3l6.4-.8z" fill="none" strokeWidth="1.9" />,
  '◇': <path d="M12 2.5 21.5 12 12 21.5 2.5 12z" fill="none" strokeWidth="2.1" />,
  '△': <path d="M12 3.2 21.7 20H2.3z" fill="none" strokeWidth="2.1" />,
  '○': <circle cx="12" cy="12" r="8.3" fill="none" strokeWidth="2.2" />,
  '□': <rect x="4.2" y="4.2" width="15.6" height="15.6" rx="3.2" fill="none" strokeWidth="2.2" />,
  '▼': <path d="M12 21 21.3 4.5H2.7z" />,
  '◈': (
    <>
      <path fillRule="evenodd" d="M12 1.8 22.2 12 12 22.2 1.8 12zM12 5.6 5.6 12l6.4 6.4 6.4-6.4z" />
      <path d="M12 8.5 15.5 12 12 15.5 8.5 12z" />
    </>
  ),
  '♠': (
    <>
      <path d="M12 2.7c-1.3 3.2-7.5 6.8-7.5 11.6 0 2.4 1.7 4.1 4 4.1 1.5 0 2.8-.7 3.5-1.8.7 1.1 2 1.8 3.5 1.8 2.3 0 4-1.7 4-4.1 0-4.8-6.2-8.4-7.5-11.6Z" />
      <path d="M11 15.6h2l1.4 5.8h-4.8z" />
    </>
  ),
  '♡': <path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.3a4.7 4.7 0 0 1 8.5 2.9c0 6.2-8.5 11.3-8.5 11.3z" fill="none" strokeWidth="2" />,
  '⚡': <path d="M13.2 2.5 4.8 13.2h5.6l-.8 8.3 8.6-11h-5.6l.6-8Z" />,
  '☁': <path d="M6.8 18.5a4.3 4.3 0 0 1-.5-8.6 5.9 5.9 0 0 1 11.2-1.7 4.9 4.9 0 0 1 1 9.3H6.8Z" />,
  '☂': (
    <>
      <path d="M12 3a9.2 9.2 0 0 0-9.2 8.9h18.4A9.2 9.2 0 0 0 12 3Z" />
      <path d="M12 11.9v6.5a2.4 2.4 0 0 0 4.8 0" fill="none" strokeWidth="2.1" />
    </>
  ),
  '❄': (
    <g fill="none" strokeLinecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17" strokeWidth="2" />
      <path d="M9.7 3.8 12 6l2.3-2.2M9.7 20.2 12 18l2.3 2.2M3.5 10.3l2.8 1.2-1.1 2.8M20.5 13.7l-2.8-1.2 1.1-2.8M20.5 10.3l-2.8 1.2 1.1 2.8M3.5 13.7l2.8-1.2-1.1-2.8" strokeWidth="1.7" />
    </g>
  ),
  '☘': (
    <>
      <circle cx="12" cy="8.2" r="4.1" />
      <circle cx="7.6" cy="13.8" r="4" />
      <circle cx="16.4" cy="13.8" r="4" />
      <path d="M12 14c0 3.2-.7 5.8-2.4 7.8" fill="none" strokeWidth="2.3" />
    </>
  ),
  '✿': (
    <>
      <g>
        <ellipse cx="12" cy="6.4" rx="2.7" ry="4.1" />
        <ellipse cx="12" cy="6.4" rx="2.7" ry="4.1" transform="rotate(72 12 12)" />
        <ellipse cx="12" cy="6.4" rx="2.7" ry="4.1" transform="rotate(144 12 12)" />
        <ellipse cx="12" cy="6.4" rx="2.7" ry="4.1" transform="rotate(216 12 12)" />
        <ellipse cx="12" cy="6.4" rx="2.7" ry="4.1" transform="rotate(288 12 12)" />
      </g>
      <circle cx="12" cy="12" r="2.4" fill="none" strokeWidth="1.8" />
    </>
  ),
  '✈': <path d="M21.5 12.3 14 11V5.2a2 2 0 0 0-4 0V11l-7.5 1.3v2.1l7.5-1.2v4.3l-2.5 1.5v1.6l4.5-1 4.5 1V19l-2.5-1.5v-4.3l7.5 1.2z" />,
  '⚓': (
    <g fill="none">
      <circle cx="12" cy="4.4" r="2.1" strokeWidth="2" />
      <path d="M12 6.5v13.2M8 11h8" strokeWidth="2.2" />
      <path d="M4 14.2a8 8 0 0 0 16 0" strokeWidth="2.4" />
      <path d="M2.4 13h4M17.6 13h4" strokeWidth="2" />
    </g>
  ),
  '⚑': (
    <>
      <path d="M5.5 21V3.5" fill="none" strokeWidth="2.4" />
      <path d="M6.5 4h11.2l-2.5 4 2.5 4H6.5z" />
    </>
  ),
  '⚙': (
    <g fill="none" strokeWidth="1.8">
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </g>
  ),
  '☯': (
    <>
      <circle cx="12" cy="12" r="9.2" fill="none" strokeWidth="2.2" />
      <path d="M12 2.8a9.2 9.2 0 0 0 0 18.4 4.6 4.6 0 0 0 0-9.2 4.6 4.6 0 0 1 0-9.2Z" />
      <circle cx="12" cy="7.4" r="1.5" fill="none" strokeWidth="1.6" />
      <circle cx="12" cy="16.6" r="1.5" />
    </>
  ),
  '♛': (
    <>
      <path d="M4 8l4.2 3.2L12 5l3.8 6.2L20 8l-1.6 9.5H5.6L4 8Z" />
      <path d="M5.6 20.5h12.8" fill="none" strokeWidth="2.2" />
    </>
  ),
  '♫': (
    <>
      <path d="M9.5 17.5V6l9-2v11.5" fill="none" strokeWidth="2.2" />
      <circle cx="7" cy="17.5" r="2.6" />
      <circle cx="16" cy="15.5" r="2.6" />
    </>
  ),
  '✂': (
    <g fill="none">
      <circle cx="6.5" cy="7" r="2.8" strokeWidth="2" />
      <circle cx="6.5" cy="17" r="2.8" strokeWidth="2" />
      <path d="M8.8 8.8 20.5 17M8.8 15.2 20.5 7" strokeWidth="2.2" />
    </g>
  ),
  '✉': (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.2" fill="none" strokeWidth="2" />
      <path d="m4 7.5 8 5.8 8-5.8" fill="none" strokeWidth="1.8" />
    </>
  ),
  '∞': <path d="M6.4 8.6c-2.4 0-4 1.5-4 3.4s1.6 3.4 4 3.4c4.2 0 7-6.8 11.2-6.8 2.4 0 4 1.5 4 3.4s-1.6 3.4-4 3.4c-4.2 0-7-6.8-11.2-6.8Z" fill="none" strokeWidth="2.2" />,
  '✔': <path d="M4.5 12.5l5 5 10-11" fill="none" strokeWidth="3" />,
  '⬢': <path d="M12 2 20.8 7v10L12 22 3.2 17V7z" />,
  '✚': <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  '☺': (
    <>
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="2" />
      <circle cx="8.8" cy="9.5" r="1.1" stroke="none" />
      <circle cx="15.2" cy="9.5" r="1.1" stroke="none" />
      <path d="M8 14c1 1.8 2.4 2.6 4 2.6s3-.8 4-2.6" fill="none" strokeWidth="2" />
    </>
  ),
  '⚽': (
    <>
      <circle cx="12" cy="12" r="9.2" fill="none" strokeWidth="2" />
      <path d="m12 6.2 4 2.9-1.5 4.6h-5L8 9.1z" />
      <g fill="none" strokeWidth="1.8">
        <path d="M12 2.8V6.2M4.4 8.6l3.6.5M19.6 8.5l-3.6.6M6.6 19l2.9-3.9M17.4 19l-2.9-3.9M12 21.2v-2.5" />
      </g>
    </>
  ),
  '🏆': (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" fillOpacity=".18" />
      <path d="M7 5H4.2a3 3 0 0 0 3.3 4M17 5h2.8a3 3 0 0 1-3.3 4M12 14v4M8.5 20.2h7M9.5 18h5" fill="none" strokeWidth="2" />
    </>
  ),
  '💎': (
    <>
      <path d="M7 4.5h10l4 5-9 10-9-10z" fill="currentColor" fillOpacity=".16" />
      <path d="M3 9.5h18M7 4.5l2 5 3 10 3-10 2-5M9 9.5l3-5 3 5" fill="none" strokeWidth="1.8" />
    </>
  ),
  '💰': (
    <>
      <path d="M8.5 8.5C6.5 7.5 5.5 6 5.5 4.5c2-.6 3.7-.4 5 .5 1.3-.9 3-1.1 5-.5 0 1.5-1 3-3 4" fill="none" strokeWidth="2" />
      <path d="M7 9.5h10l2.2 6.2A4.5 4.5 0 0 1 15 22H9a4.5 4.5 0 0 1-4.2-6.3L7 9.5Z" fill="currentColor" fillOpacity=".14" />
      <path d="M12 12v7M14.5 14.2c0-1-1-1.7-2.5-1.7s-2.5.7-2.5 1.7 1 1.5 2.5 1.8 2.5.8 2.5 1.8-1 1.7-2.5 1.7-2.5-.7-2.5-1.7" fill="none" strokeWidth="1.7" />
    </>
  ),
  '👑': (
    <>
      <path d="M4 8l4.2 3.2L12 5l3.8 6.2L20 8l-1.6 9.5H5.6L4 8Z" fill="currentColor" fillOpacity=".2" />
      <path d="M5.6 20.5h12.8M4.5 7.5l6.5-4 6.5 4" fill="none" strokeWidth="2" />
      <g fill="currentColor" stroke="none"><circle cx="12" cy="12.5" r="1.1" /><circle cx="7" cy="11.2" r=".9" /><circle cx="17" cy="11.2" r=".9" /></g>
    </>
  ),
  '⚔': (
    <>
      <path d="M4.5 4.5h3.2L20 17l-2.5 2.5L5 6.8V4.5ZM19.5 4.5h-3.2L4 17l2.5 2.5L19 6.8V4.5Z" fill="none" strokeWidth="1.9" />
      <path d="M5 18.5 6.5 17M19 18.5 17.5 17M5.5 14.5l4 4M18.5 14.5l-4 4" fill="none" strokeWidth="2" />
    </>
  ),
  '🛡': (
    <>
      <path d="M12 2.8 20 6v5.7c0 4.4-3 7.9-8 9.5-5-1.6-8-5.1-8-9.5V6l8-3.2Z" fill="currentColor" fillOpacity=".14" />
      <path d="m8.2 12.2 2.7 2.7 5-5.2" fill="none" strokeWidth="2.1" />
    </>
  ),
  '🔑': (
    <>
      <circle cx="8" cy="15" r="4" fill="currentColor" fillOpacity=".12" />
      <path d="M11 12 20.5 2.5M16.5 6.5 19 9M14 9l2.2 2.2M18 2l2.5 2.5" fill="none" strokeWidth="2.1" />
    </>
  ),
  '🔒': (
    <>
      <rect x="5" y="10" width="14" height="10.5" rx="2.4" fill="currentColor" fillOpacity=".16" />
      <path d="M8 10V7.2a4 4 0 0 1 8 0V10M12 14.2v2.6" fill="none" strokeWidth="2.1" />
    </>
  ),
  '🎁': (
    <>
      <rect x="3.5" y="9" width="17" height="11.5" rx="1.8" fill="currentColor" fillOpacity=".14" />
      <path d="M3.5 12.8h17M12 9v11.5M7.8 9C6 9 5 7.8 5 6.6S6 4.5 7.3 4.5c2 0 4.7 4.5 4.7 4.5S9.7 9 7.8 9ZM16.2 9c1.8 0 2.8-1.2 2.8-2.4s-1-2.1-2.3-2.1c-2 0-4.7 4.5-4.7 4.5s2.3 0 4.2 0Z" fill="none" strokeWidth="1.9" />
    </>
  ),
  '📦': (
    <>
      <path d="M3.5 8.2 12 4l8.5 4.2v8.4L12 20.5 3.5 16.6V8.2Z" fill="currentColor" fillOpacity=".14" />
      <path d="M3.5 8.2 12 12.4l8.5-4.2M12 12.4v8.1M7.8 6.1l8.5 4.2" fill="none" strokeWidth="1.9" />
    </>
  ),
  '🧪': (
    <>
      <path d="M9 3h6M10 3v5.2L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 8.2V3" fill="none" strokeWidth="2" />
      <path d="M7 14.5h10M8.2 16.5c1.3-.8 2.5-.8 3.8 0s2.5.8 3.8 0" fill="none" strokeWidth="1.7" />
    </>
  ),
  '💣': (
    <>
      <circle cx="10.5" cy="14" r="7" fill="currentColor" fillOpacity=".2" />
      <path d="M15.8 8.8l1.7-1.7M17 4.5c.5 1.7 1.5 2.7 3.2 3.2M17 4.5c-1.2-.3-2.3 0-3.2.8M7.5 12.5c.5-1.2 1.4-2.1 2.6-2.6" fill="none" strokeWidth="2" />
    </>
  ),
  '🧲': (
    <>
      <path d="M5 4v8.5a7 7 0 0 0 14 0V4h-4.5v8.5a2.5 2.5 0 0 1-5 0V4H5Z" fill="currentColor" fillOpacity=".14" />
      <path d="M5 7.5h4.5M14.5 7.5H19" fill="none" strokeWidth="2.1" />
    </>
  ),
  '🎲': (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.2" fill="currentColor" fillOpacity=".12" />
      <g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="15.5" cy="15.5" r="1.3" /></g>
    </>
  ),
  '🗺': (
    <>
      <path d="M3.5 6.2 8.6 4l6.8 2.2 5.1-2.2v13.6L15.4 20l-6.8-2.2L3.5 20V6.2Z" fill="currentColor" fillOpacity=".14" />
      <path d="M8.6 4v13.8M15.4 6.2V20" fill="none" strokeWidth="1.8" />
    </>
  ),
  '🧭': (
    <>
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="2" />
      <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" fill="currentColor" fillOpacity=".25" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  '🎯': (
    <>
      <circle cx="12" cy="12" r="8.5" fill="none" strokeWidth="2" />
      <circle cx="12" cy="12" r="5" fill="none" strokeWidth="2" />
      <circle cx="12" cy="12" r="1.8" />
      <path d="M12 12 20.5 3.5M16.5 3.5h4v4" fill="none" strokeWidth="2" />
    </>
  ),
  '🏅': (
    <>
      <path d="m7 2.8 3 6M17 2.8l-3 6" fill="none" strokeWidth="2.1" />
      <circle cx="12" cy="14.5" r="5.5" fill="currentColor" fillOpacity=".14" />
      <path d="m12 11.5.8 1.7 1.9.3-1.4 1.3.3 1.9-1.6-.9-1.6.9.3-1.9-1.4-1.3 1.9-.3.8-1.7Z" fill="currentColor" stroke="none" />
    </>
  ),
  '📣': (
    <>
      <path d="M4 10.5v3a1.5 1.5 0 0 0 1.5 1.5H8l7.5 4V5L8 9H5.5A1.5 1.5 0 0 0 4 10.5Z" fill="currentColor" fillOpacity=".16" />
      <path d="M8 15v4M18 9.5a4 4 0 0 1 0 5" fill="none" strokeWidth="2" />
    </>
  ),
  '🎒': (
    <>
      <path d="M7.5 8V6.5a4.5 4.5 0 0 1 9 0V8" fill="none" strokeWidth="2" />
      <rect x="5" y="8" width="14" height="12.5" rx="3.4" fill="currentColor" fillOpacity=".14" />
      <path d="M5 13h14M9 16.5h6" fill="none" strokeWidth="1.8" />
    </>
  ),
  '📚': (
    <>
      <path d="M4 5.5h4v15H4zM9.5 4h4v16.5h-4zM15 6l4 1-3.2 14.5-4-1z" fill="currentColor" fillOpacity=".14" />
      <path d="M9.5 8h4M15.3 9.5l3.8.8" fill="none" strokeWidth="1.6" />
    </>
  ),
  '🛒': (
    <>
      <path d="M2.8 4.5h2.6l2.5 10.7a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.4-1.1L21 8H6" fill="none" strokeWidth="2" />
      <circle cx="9" cy="19.5" r="1.5" />
      <circle cx="17" cy="19.5" r="1.5" />
    </>
  ),
  '💬': (
    <>
      <path d="M4 5.5h16a1.8 1.8 0 0 1 1.8 1.8v8.2a1.8 1.8 0 0 1-1.8 1.8h-7.3L8 21v-3.7H4a1.8 1.8 0 0 1-1.8-1.8V7.3A1.8 1.8 0 0 1 4 5.5Z" fill="currentColor" fillOpacity=".14" />
      <g fill="currentColor" stroke="none"><circle cx="8" cy="11.5" r="1" /><circle cx="12" cy="11.5" r="1" /><circle cx="16" cy="11.5" r="1" /></g>
    </>
  ),
  '⏱': (
    <>
      <circle cx="12" cy="13.5" r="7.2" fill="currentColor" fillOpacity=".12" />
      <path d="M12 13.5V9.2M12 2.8v2M9.6 3h4.8M18.3 7.2l1.4-1.4M5.7 7.2 4.3 5.8" fill="none" strokeWidth="2" />
    </>
  ),
  '💡': (
    <>
      <path d="M8.3 14.6a6.2 6.2 0 1 1 7.4 0c-.5.4-.7 1-.7 1.7V18H9v-1.7c0-.7-.2-1.3-.7-1.7Z" fill="currentColor" fillOpacity=".16" />
      <path d="M9.5 21h5M12 6.7v2.1M9.2 8.7l1.2 1.2M14.8 8.7l-1.2 1.2M3.8 4.5l1 1M20.2 4.5l-1 1" fill="none" strokeWidth="1.9" />
    </>
  ),
  '🔮': (
    <>
      <circle cx="12" cy="10.5" r="6.8" fill="currentColor" fillOpacity=".16" />
      <path d="M7 16.5h10l1.5 4.5h-13L7 16.5Z" fill="currentColor" fillOpacity=".14" />
      <path d="M9.5 8.5c.6-1.5 1.8-2.5 3.4-2.8M8.2 12.2c1.1.7 2.2.9 3.4.8" fill="none" strokeWidth="1.7" />
    </>
  ),
  '🚀': (
    <>
      <path d="M14.5 4.2c3.2.4 5.1 2.3 5.5 5.5-2.2 4-5.7 7.2-10 9.3L7.3 16.3c2.1-4.3 5.3-7.8 7.2-12.1Z" fill="currentColor" fillOpacity=".16" />
      <circle cx="14.5" cy="9.5" r="1.8" fill="none" strokeWidth="1.9" />
      <path d="M7.3 16.3 4.2 16l1.3-3.3M10 19l-.3 3.2 3.3-1.3M5.5 18.5l-2.2 2.2" fill="none" strokeWidth="2" />
    </>
  ),
  '🤖': (
    <>
      <rect x="4.5" y="8" width="15" height="12" rx="3" fill="currentColor" fillOpacity=".14" />
      <path d="M12 8V4M9.5 4h5M2.8 12.5v3.5M21.2 12.5v3.5M8.8 17h6.4" fill="none" strokeWidth="2" />
      <g fill="currentColor" stroke="none"><circle cx="9" cy="13" r="1.3" /><circle cx="15" cy="13" r="1.3" /></g>
    </>
  ),
  '👾': (
    <>
      <path d="M12 3.5c-5 0-8 3.2-8 7.1 0 4.7 4.6 8.7 8 9.9 3.4-1.2 8-5.2 8-9.9 0-3.9-3-7.1-8-7.1Z" fill="currentColor" fillOpacity=".16" />
      <g fill="currentColor" stroke="none"><circle cx="8.5" cy="11" r="1.4" /><circle cx="15.5" cy="11" r="1.4" /></g>
      <path d="M9 15.2c1 .8 2 1.2 3 1.2s2-.4 3-1.2" fill="none" strokeWidth="1.7" />
    </>
  ),
  '👻': (
    <>
      <path d="M5 20V10a7 7 0 0 1 14 0v10l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2L5 20Z" fill="currentColor" fillOpacity=".16" />
      <g fill="currentColor" stroke="none"><circle cx="9.3" cy="10.5" r="1.3" /><circle cx="14.7" cy="10.5" r="1.3" /></g>
      <path d="M9.5 14.2c1.6 1 3.4 1 5 0" fill="none" strokeWidth="1.7" />
    </>
  ),
  '🦄': (
    <>
      <path d="M8 20c0-4.5-1.8-7.3-1.8-10.2C6.2 6.5 8.9 4.2 12 4.2c3.5 0 6 2.5 6 5.8 0 2.8-1.7 5.2-4.2 6.4L14 20h-6Z" fill="currentColor" fillOpacity=".14" />
      <path d="M14.5 4.8 17.8 1l.4 4.5M7 8.5 3.5 7l3.3-1.8" fill="none" strokeWidth="1.9" />
      <circle cx="14.2" cy="10.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  '🦖': (
    <>
      <path d="M3.8 17.5c2.4 0 3.8-1.4 4.5-3.2 1-2.6 3.4-4.4 6.4-4.4 2.8 0 5 1.8 5.6 4.4l1.8 1.5c.9.8.6 2.2-.6 2.2h-4.6c-1.3 2-3.5 3.2-6.2 3.2H6.8l.7-2.4-3.7-.3Z" fill="currentColor" fillOpacity=".16" />
      <path d="M3.5 8.2c1.8.2 3.2 1.3 3.9 2.8" fill="none" strokeWidth="2.2" />
      <circle cx="15.3" cy="12.7" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  '🔥': (
    <>
      <path d="M12 2.8c1 3.4 4.8 5.5 4.8 10.2A4.8 4.8 0 0 1 12 18c-2.8 0-5-2-5-4.7 0-2.1 1.4-3.6 2.1-5.6.8 1.1 1.5 1.8 2.4 2.2-.1-2.2.5-4.2 2.5-7.1Z" fill="currentColor" fillOpacity=".18" />
      <path d="M12 21c2.2 0 4-1.5 4-3.5 0-2.3-2.2-3.2-4-5.5-1.8 2.3-4 3.2-4 5.5 0 2 1.8 3.5 4 3.5Z" fill="currentColor" fillOpacity=".35" />
    </>
  ),
  '🌈': (
    <g fill="none" strokeWidth="2.2" strokeLinecap="round">
      <path d="M3.5 19a8.5 8.5 0 0 1 17 0" />
      <path d="M7 19a5 5 0 0 1 10 0" />
      <path d="M10.3 19a1.7 1.7 0 0 1 3.4 0" />
    </g>
  ),
  '🎈': (
    <>
      <path d="M12 3.5c3 0 5.3 2.4 5.3 5.4 0 3.3-2.8 6.1-5.3 7.4-2.5-1.3-5.3-4.1-5.3-7.4 0-3 2.3-5.4 5.3-5.4Z" fill="currentColor" fillOpacity=".16" />
      <path d="M11.5 16.3 10.8 18h2.4l-.7-1.7M12 18c0 2-1.3 2.4-1.3 3.5M9.2 7.5c.4-1.2 1.2-2 2.4-2.3" fill="none" strokeWidth="1.8" />
    </>
  ),
  '🌍': (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".14" />
      <path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z" fill="none" strokeWidth="1.8" />
    </>
  ),
  '🐱': (
    <>
      <path d="M4 20 3 8l4.5 2.5a8 8 0 0 1 9 0L21 8l-1 12c-1 1.5-4.5 2.2-8 2.2S5 21.5 4 20Z" fill="currentColor" fillOpacity=".14" />
      <g fill="currentColor" stroke="none"><circle cx="9" cy="13.2" r="1.2" /><circle cx="15" cy="13.2" r="1.2" /></g>
      <path d="m10.6 16 1.4.9 1.4-.9M12 16.9v1.6M8 18.4l-2.2 1.2M16 18.4l2.2 1.2M3.8 9.5 4.9 6l2.6 1.8M20.2 9.5 19.1 6l-2.6 1.8" fill="none" strokeWidth="1.6" />
    </>
  ),
  '🐶': (
    <>
      <path d="M4.5 8.2C3.3 9.5 3 11.8 3.8 14c.6 1.7 2 2.7 3.5 2.4L8 19.5c1.3 1.4 2.6 2 4 2s2.7-.6 4-2l.7-3.1c1.5.3 2.9-.7 3.5-2.4.8-2.2.5-4.5-.7-5.8-.8-.9-2.1-1.2-3.4-.8L14 6H10L7.9 7.4c-1.3-.4-2.6-.1-3.4.8Z" fill="currentColor" fillOpacity=".14" />
      <g fill="currentColor" stroke="none"><circle cx="9" cy="12.4" r="1.2" /><circle cx="15" cy="12.4" r="1.2" /><ellipse cx="12" cy="15.5" rx="1.8" ry="1.3" /></g>
      <path d="M12 16.8v1.2M9.5 18.2c.8.8 1.6 1.2 2.5 1.2s1.7-.4 2.5-1.2" fill="none" strokeWidth="1.5" />
    </>
  ),
  '🦊': (
    <>
      <path d="M3 4.5 8.5 7a8.6 8.6 0 0 1 7 0L21 4.5l-1.4 8.2c-.6 4.1-3.5 7.3-7.6 8.3-4.1-1-7-4.2-7.6-8.3L3 4.5Z" fill="currentColor" fillOpacity=".14" />
      <path d="M7.5 10.2 10 12l-2.5 1.6M16.5 10.2 14 12l2.5 1.6M12 14.5v2.4M9.5 17.6c1.6 1 3.4 1 5 0" fill="none" strokeWidth="1.7" />
    </>
  ),
  '🐼': (
    <>
      <circle cx="12" cy="12.5" r="8.5" fill="currentColor" fillOpacity=".14" />
      <circle cx="5.5" cy="6.5" r="2.7" fill="currentColor" />
      <circle cx="18.5" cy="6.5" r="2.7" fill="currentColor" />
      <ellipse cx="8.8" cy="11.5" rx="2.2" ry="2.8" fill="currentColor" fillOpacity=".55" />
      <ellipse cx="15.2" cy="11.5" rx="2.2" ry="2.8" fill="currentColor" fillOpacity=".55" />
      <path d="M12 14.8v1.5M9.5 17.8c1.6.8 3.4.8 5 0" fill="none" strokeWidth="1.6" />
    </>
  ),
  '🐸': (
    <>
      <circle cx="12" cy="14.5" r="7" fill="currentColor" fillOpacity=".14" />
      <circle cx="7.2" cy="7.5" r="3.2" fill="currentColor" fillOpacity=".2" />
      <circle cx="16.8" cy="7.5" r="3.2" fill="currentColor" fillOpacity=".2" />
      <g fill="currentColor" stroke="none"><circle cx="7.2" cy="7.5" r="1" /><circle cx="16.8" cy="7.5" r="1" /></g>
      <path d="M8 13c2.6.8 5.4.8 8 0M10.4 17.5c1 .7 2.2.7 3.2 0" fill="none" strokeWidth="1.7" />
    </>
  ),
  '🐙': (
    <>
      <path d="M12 3.5c-4 0-7 3-7 6.8 0 1.8.6 3.4 1.6 4.7v4c0 1.4 1.8 1.9 2.5.6l.8-1.4.7 2.3c.4 1.3 2.2 1.3 2.6 0l.8-2.4.8 2.4c.4 1.3 2.2 1.3 2.6 0l.7-2.3.8 1.4c.7 1.3 2.5.8 2.5-.6v-4c1-1.3 1.6-2.9 1.6-4.7 0-3.8-3-6.8-7-6.8Z" fill="currentColor" fillOpacity=".14" />
      <g fill="currentColor" stroke="none"><circle cx="9.3" cy="10" r="1.2" /><circle cx="14.7" cy="10" r="1.2" /></g>
      <path d="M10.5 13.2c1 .6 2 .6 3 0" fill="none" strokeWidth="1.5" />
    </>
  ),
  '🐝': (
    <>
      <ellipse cx="7" cy="7.2" rx="4.2" ry="2.6" transform="rotate(-28 7 7.2)" fill="currentColor" fillOpacity=".3" />
      <ellipse cx="17" cy="7.2" rx="4.2" ry="2.6" transform="rotate(28 17 7.2)" fill="currentColor" fillOpacity=".3" />
      <ellipse cx="12" cy="14" rx="4.3" ry="6.4" fill="currentColor" fillOpacity=".16" />
      <path d="M7.9 12h8.2M8.2 16h7.6" fill="none" strokeWidth="2" />
      <g fill="currentColor" stroke="none"><circle cx="10" cy="9.5" r="1" /><circle cx="14" cy="9.5" r="1" /></g>
    </>
  ),
  '🐬': (
    <>
      <path d="M3 13c3.5.2 5.5-.8 7.5-2.6 2.4-2.2 4.8-3.4 7.8-3.2l2.7-3.2.8 3.8 1.9 1.1-2.1 1.8c-.4 2.7-1.7 4.8-4 6.3l.9 4.5h-3.1l-1.2-3c-2.4.3-4.7-.2-7-1.6L4 19l1.3-4.2c-.7-.5-1.4-.6-2.3-.6Z" fill="currentColor" fillOpacity=".14" />
      <path d="M8.5 12.8c1.4.3 2.8.1 4.2-.7" fill="none" strokeWidth="1.5" />
      <circle cx="12.7" cy="11.2" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  '🦁': (
    <>
      <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity=".14" strokeWidth="2" strokeDasharray="3 2" />
      <circle cx="12" cy="12.5" r="5.5" fill="none" strokeWidth="1.8" />
      <g fill="currentColor" stroke="none"><circle cx="9.5" cy="12" r="1" /><circle cx="14.5" cy="12" r="1" /><path d="M12 13.5 10.7 15h2.6L12 13.5Z" /></g>
      <path d="M9.8 17c1.4.8 3 .8 4.4 0" fill="none" strokeWidth="1.5" />
    </>
  ),
  '🐧': (
    <>
      <path d="M12 3.2c-3 0-5.3 2.4-5.3 5.5v1C5 11.2 4 13.7 4 16c0 2.7 3.1 4.8 8 4.8s8-2.1 8-4.8c0-2.3-1-4.8-2.7-6.3v-1c0-3.1-2.3-5.5-5.3-5.5Z" fill="currentColor" fillOpacity=".16" />
      <path d="M9.5 9h.01M14.5 9h.01" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M12 10.5 10.4 12.3h3.2L12 10.5ZM8.5 15.2c0 2 1.4 3.4 3.5 3.4s3.5-1.4 3.5-3.4" fill="none" strokeWidth="1.7" />
    </>
  ),
  '🦋': (
    <>
      <path d="M12 7c-2.4-3.6-6.6-4.4-7.7-1.7-.9 2.2 1 4.4 4.4 5.2-3 .6-4.7 2.4-3.7 4.5 1 2.3 4.5 1.7 7-1.3V7ZM12 7c2.4-3.6 6.6-4.4 7.7-1.7.9 2.2-1 4.4-4.4 5.2 3 .6 4.7 2.4 3.7 4.5-1 2.3-4.5 1.7-7-1.3V7Z" fill="currentColor" fillOpacity=".16" />
      <path d="M12 6v15M10 4.8 9 2.5M14 4.8l1-2.3" fill="none" strokeWidth="1.8" />
    </>
  ),
  '🐰': (
    <>
      <path d="M8.2 10.2C7.1 7.8 7 4 8.7 2.7c1.8-1 3.3 2 3.6 6.2.6-4.2 2.3-7.1 4-5.9 1.6 1.3 1.2 5.1-.1 7.4" fill="none" strokeWidth="2" />
      <path d="M12 8.5c-4 0-6.8 3.2-6.8 7 0 3.2 2.8 5.7 6.8 5.7s6.8-2.5 6.8-5.7c0-3.8-2.8-7-6.8-7Z" fill="currentColor" fillOpacity=".14" />
      <g fill="currentColor" stroke="none"><circle cx="9.5" cy="14" r="1.1" /><circle cx="14.5" cy="14" r="1.1" /><ellipse cx="12" cy="16.3" rx="1.4" ry="1" /></g>
      <path d="M12 17.3v1.3M10 18.8c.6.5 1.3.8 2 .8s1.4-.3 2-.8" fill="none" strokeWidth="1.5" />
    </>
  ),
  '🍕': (
    <>
      <path d="M3.5 5.2C8 3.8 15.8 3.8 20.5 5.2L12 21 3.5 5.2Z" fill="currentColor" fillOpacity=".14" />
      <path d="M3.5 5.2c4.5-1.4 12.5-1.4 17 0" fill="none" strokeWidth="2.2" />
      <g fill="currentColor" stroke="none"><circle cx="9" cy="9" r="1.2" /><circle cx="15" cy="9.5" r="1.2" /><circle cx="12" cy="14" r="1.2" /></g>
    </>
  ),
  '🍩': (
    <>
      <circle cx="12" cy="12" r="8.2" fill="currentColor" fillOpacity=".16" />
      <circle cx="12" cy="12" r="3.2" fill="none" strokeWidth="2.2" />
      <path d="M8 7.5c1 .2 1.7.5 2.2 1M14.8 5.7l.6 1.4M17.6 10.2l1.3.5M15.2 15.2l1 1.2M8.7 16.7l-.6 1.2M6.2 11.7l-1.3.4" fill="none" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  '🍎': (
    <>
      <path d="M12 7.2c-1.6-1.2-4.2-1.4-5.8.4-2 2.2-1.7 6.7.5 9.8 1.4 2 3.1 3 5.3 3s3.9-1 5.3-3c2.2-3.1 2.5-7.6.5-9.8-1.6-1.8-4.2-1.6-5.8-.4Z" fill="currentColor" fillOpacity=".16" />
      <path d="M12 7.2c0-2.3 1.2-4 3.2-4.8M12 7.2c-.9-1.4-2.2-2-3.8-2M9.5 10c.4-.9 1.1-1.4 2-1.6" fill="none" strokeWidth="2" />
    </>
  ),
  '🍌': (
    <>
      <path d="M4 5.5c1.2 6.6 5.2 11.8 11.3 13.9 2.5.9 4.2-.8 4-2.6-.9.7-2.1.7-3.4.2C10.8 15.2 7.7 11 6.8 5.9 6.6 4.9 4.6 4.4 4 5.5Z" fill="currentColor" fillOpacity=".16" />
      <path d="M19.3 16.8c-.3 1.2-1.5 1.9-3 2.1M4 5.5c-.2-.8.2-1.4.8-1.6" fill="none" strokeWidth="1.9" />
    </>
  ),
  '🍓': (
    <>
      <path d="M12 8c-4.5 0-7.5 2.6-6.9 5.8.6 3.1 4.2 6.6 6.9 7.6 2.7-1 6.3-4.5 6.9-7.6C19.5 10.6 16.5 8 12 8Z" fill="currentColor" fillOpacity=".16" />
      <path d="M8.5 7.2c.8-1.4 2-2.2 3.5-2.2s2.7.8 3.5 2.2M9 5.3 7.8 3.5M12 5V2.8M15 5.3l1.2-1.8" fill="none" strokeWidth="1.9" />
      <g fill="currentColor" stroke="none"><circle cx="9.2" cy="11.5" r=".8" /><circle cx="12" cy="11" r=".8" /><circle cx="14.8" cy="11.5" r=".8" /><circle cx="10.5" cy="14.5" r=".8" /><circle cx="13.5" cy="14.5" r=".8" /><circle cx="12" cy="17.5" r=".8" /></g>
    </>
  ),
  '🍒': (
    <>
      <path d="M8.5 9.5c-.2 4.2-3.2 7.5-4.7 10M15.5 9.5c-.8 3.7-2.5 7-4.5 10M9 5.5c2.2.4 4.4 1.7 6.5 4M12.5 3.2c.5 1.8 1.4 3.3 3 4.3" fill="none" strokeWidth="2" />
      <circle cx="7" cy="17.5" r="3.5" fill="currentColor" fillOpacity=".2" />
      <circle cx="15.5" cy="17.5" r="3.5" fill="currentColor" fillOpacity=".2" />
      <path d="M4.8 16.2c.5-.8 1.3-1.3 2.2-1.4" fill="none" strokeWidth="1.4" />
    </>
  ),
  '🍉': (
    <>
      <path d="M3 8.5C7 4.5 12 3 17 4.5c2 .6 3.6 1.8 4 3.8-2 6.5-7.5 11-14.5 12C4.5 16.2 3.5 12.2 3 8.5Z" fill="currentColor" fillOpacity=".14" />
      <path d="M5.5 7.2C9.5 5 13.5 4.4 17 5.3M6 16.5c5.1-1.3 9.2-4.5 11.8-9.1" fill="none" strokeWidth="1.7" />
      <g fill="currentColor" stroke="none"><circle cx="9.5" cy="9.2" r=".9" /><circle cx="13.8" cy="8" r=".9" /><circle cx="10.8" cy="12.7" r=".9" /><circle cx="8" cy="13.2" r=".9" /></g>
    </>
  ),
  '🍔': (
    <>
      <path d="M5 8.5C5 5.8 7.8 4 12 4s7 1.8 7 4.5H5Z" fill="currentColor" fillOpacity=".16" />
      <path d="M4 11h16M4.8 14h14.4M5 17.2c0 2 2.3 3.3 7 3.3s7-1.3 7-3.3H5Z" fill="none" strokeWidth="2" />
      <path d="M8 6.3h.01M11.5 5.7h.01M15.5 6.5h.01" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  '🍦': (
    <>
      <path d="M7 10.5h10l-5 10-5-10Z" fill="currentColor" fillOpacity=".14" />
      <path d="M7.5 10.5a4.5 4.5 0 0 1 9 0c0 1.6-1.2 2.6-2.7 2.6H10.2c-1.5 0-2.7-1-2.7-2.6Z" fill="currentColor" fillOpacity=".22" />
      <path d="M9 13.2l1.4 1.4M11 15.2l1.4 1.4M8.5 10.5c1.2-1.4 5.8-1.4 7 0" fill="none" strokeWidth="1.7" />
    </>
  ),
  '🎂': (
    <>
      <path d="M4 12h16v7.5H4z" fill="currentColor" fillOpacity=".14" />
      <path d="M4 12c0-2 1.2-3.2 2.5-3.2S9 10 9 12c0-2 1.2-3.2 2.5-3.2S14 10 14 12c0-2 1.2-3.2 2.5-3.2S19 10 20 12M4 15.8c1.5 0 1.8 1.3 3.2 1.3s1.7-1.3 3.2-1.3 1.7 1.3 3.2 1.3 1.7-1.3 3.2-1.3 1.7 1.3 3.2 1.3M12 8.8V6.8M12 4.5c.8.7.8 1.5 0 2.3-.8-.8-.8-1.6 0-2.3Z" fill="none" strokeWidth="1.8" />
    </>
  ),
  '🍭': (
    <>
      <circle cx="10" cy="9" r="6" fill="currentColor" fillOpacity=".16" />
      <path d="M10 3c2.3 1.8 3.2 4.2 2.6 7.2M15.6 10.5c-2.4.6-4.8-.2-7.2-2.3M7.5 13.8c.2-3 1.8-5.5 4.8-7.4M13.8 14.2 20 20.5" fill="none" strokeWidth="1.9" />
    </>
  ),
  '🥕': (
    <>
      <path d="M6 21c-.6-4.6.8-8.6 4.2-12 2.5-2.5 5.6-3.7 8.4-3.4-.3 2.8-1.5 5.9-4 8.4C11.2 17.4 8.5 19.4 6 21Z" fill="currentColor" fillOpacity=".16" />
      <path d="M15 7.5c.4-2.4 1.8-4.3 4-5-.2 2.3-1.1 4-2.7 5.2M17 11c1.6-.5 3.1-.2 4.5.9-1.6 1.2-3.2 1.4-4.8.8M8.8 12.3 11 14.5M11 9.8l2.2 2.2M7 15.8l1.8 1.8" fill="none" strokeWidth="1.8" />
    </>
  ),
};

export function TeamGlyph({ icon, className }: { icon?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
      className={cn('h-[58%] w-[58%]', className)}
      aria-hidden="true"
      focusable="false"
    >
      {TEAM_GLYPHS[icon ?? '★'] ?? TEAM_GLYPHS['★']}
    </svg>
  );
}

/** Maps the stored gameplay format icons to the same icon family. */
const FORMAT_ICONS: Record<string, IconName> = {
  '👥': 'users',
  '🏆': 'trophy',
  '🤝': 'users',
  '⚡': 'lightning',
  '🎲': 'sparkles',
};

export function FormatIcon({ icon, className }: { icon?: string; className?: string }) {
  const name = FORMAT_ICONS[icon ?? ''] ?? 'sparkles';
  return <Icon name={name} className={className} />;
}
