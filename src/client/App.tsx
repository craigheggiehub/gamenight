import { Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePage } from './pages/Home';
import { InfoPage } from './pages/Info';
import { SetupPage } from './pages/Setup';
import { HostPage } from './pages/Host';
import { DisplayPage } from './pages/Display';
import { JoinPage } from './pages/Join';
import { AdminPage } from './pages/Admin';

export function App() {
  return (
    <ErrorBoundary>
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
