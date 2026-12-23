import type { Action, ScoringMode } from '../../../shared/types';
import type { AckResult } from '../../lib/socket';
import { Button, Modal } from '../../components/ui';

export interface ActFn {
  (action: Action): Promise<AckResult>;
}

export function rankTeams<T extends { id: string; totalScore: number; championshipScore: number }>(teams: T[], mode: ScoringMode): T[] {
  return [...teams].sort((a, b) => {
    if (mode === 'championship' && b.championshipScore !== a.championshipScore) return b.championshipScore - a.championshipScore;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.id.localeCompare(b.id);
  });
}

export function formatRecoveryTime(seconds: number): string {
  if (seconds <= 0) return 'Expired — create a new one';
  const totalMin = Math.ceil(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `Valid for ${h}h${m > 0 ? ` ${m}m` : ''}`;
  return `Valid for ${m} more min`;
}

// ---------------------------------------------------------------------------
// Confirm dialog (used for destructive / irreversible actions)
// ---------------------------------------------------------------------------
export function ConfirmModal({
  open,
  title,
  text,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="lg"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-white/80">{text}</p>
    </Modal>
  );
}
