import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { usePrefs } from './lib/prefs';
import { sound } from './lib/sound';
import { HomePage } from './pages/Home';
import { InfoPage } from './pages/Info';
import { SetupPage } from './pages/Setup';
import { HostPage } from './pages/Host';
import { DisplayPage } from './pages/Display';
import { JoinPage } from './pages/Join';
import { AdminPage } from './pages/Admin';

/** Starts background music as soon as the app opens, and keeps it through setup until a game starts. */
function BackgroundMusic() {
  const { pathname } = useLocation();
  const { prefs } = usePrefs();
  useEffect(() => {
    if (pathname === '/' || pathname === '/setup' || pathname === '/info') {
      if (prefs.music && prefs.volume > 0.001) sound.playMusic('background');
      else sound.stopMusic();
    } else if (pathname === '/join' || pathname.startsWith('/j/') || pathname === '/admin') {
      sound.stopMusic();
    }
  }, [pathname, prefs.music, prefs.volume]);
  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <BackgroundMusic />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/info" element={<InfoPage />} />
        <Route path="/setup" element={<SetupPage />} />
        <Route path="/host" element={<HostPage />} />
        <Route path="/display" element={<DisplayPage />} />
        <Route path="/d/:code/:pair" element={<DisplayPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/j/:code" element={<JoinPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}
