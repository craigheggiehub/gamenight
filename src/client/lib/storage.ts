export interface ControllerCreds {
  sessionId: string;
  controllerKey: string;
  code?: string;
}

export interface DisplayCreds {
  sessionId: string;
  displayToken: string;
  code?: string;
}

export interface PlayerCreds {
  sessionId: string;
  playerId: string;
  playerToken: string;
  name: string;
  /** Session code is stored so a new join link can replace an older saved player. */
  code?: string;
}

export const CONTROLLER_KEY = 'gn.controller';
export const DISPLAY_KEY = 'gn.display';
export const PLAYER_KEY = 'gn.player';
export const PREFS_KEY = 'gn.prefs';

function readJson<T>(storage: Storage | null, key: string): T | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: Storage | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be unavailable (private mode) */
  }
}

function localStorageSafe(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sessionStorageSafe(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function loadCreds(): ControllerCreds | null {
  return readJson<ControllerCreds>(localStorageSafe(), CONTROLLER_KEY);
}
export function saveCreds(creds: ControllerCreds | null): void {
  writeJson(localStorageSafe(), CONTROLLER_KEY, creds);
}
export function clearCreds(): void {
  saveCreds(null);
}

export function loadDisplayCreds(): DisplayCreds | null {
  return readJson<DisplayCreds>(sessionStorageSafe(), DISPLAY_KEY);
}
export function saveDisplayCreds(creds: DisplayCreds | null): void {
  writeJson(sessionStorageSafe(), DISPLAY_KEY, creds);
}
export function clearDisplayCreds(): void {
  saveDisplayCreds(null);
}

export function loadPlayerCreds(): PlayerCreds | null {
  return readJson<PlayerCreds>(localStorageSafe(), PLAYER_KEY);
}
export function savePlayerCreds(creds: PlayerCreds | null): void {
  writeJson(localStorageSafe(), PLAYER_KEY, creds);
}
export function clearPlayerCreds(): void {
  savePlayerCreds(null);
}
