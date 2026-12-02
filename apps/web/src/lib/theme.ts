export const THEME_STORAGE_KEY = 'agrosphere-theme';

const THEME_CHANGE_EVENT = 'agrosphere-theme-change';
let temporaryTheme: boolean | null = null;

export function readBrowserDark(): boolean | null {
  if (temporaryTheme !== null) return temporaryTheme;
  try {
    const theme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (theme === 'dark' || theme === 'light') return theme === 'dark';
  } catch {
    // The account preference remains available when browser storage is blocked.
  }
  return null;
}

export function setBrowserDark(dark: boolean) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
    temporaryTheme = null;
  } catch {
    temporaryTheme = dark;
  }
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function subscribeBrowserTheme(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === THEME_STORAGE_KEY || event.key === null) callback();
  }

  window.addEventListener('storage', onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
  };
}
