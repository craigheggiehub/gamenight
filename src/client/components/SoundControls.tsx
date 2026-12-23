import { useState } from 'react';
import { Modal, Toggle } from './ui';
import { Icon } from './Icon';
import { usePrefs } from '../lib/prefs';
import { sound } from '../lib/sound';

/**
 * Shared sound panel: sound effects toggle, background music toggle, volume slider
 * and test buttons. Used in Home settings, the host header and the TV display.
 */
export function SoundControls({ onToast }: { onToast?: (msg: string) => void }) {
  const { prefs, setPref } = usePrefs();
  return (
    <div className="divide-y divide-white/10">
      <Toggle
        label="Sound effects"
        description="Countdown ticks, time-up buzzer, correct/wrong, score and reveal sounds."
        checked={prefs.sound}
        onChange={(v) => setPref('sound', v)}
      />
      <Toggle
        label="Background music"
        description="The soft loop from the home screen through setup, lobby and intros, plus the winner fanfare."
        checked={prefs.music}
        onChange={(v) => setPref('music', v)}
      />
      <div className="py-3">
        <label className="mb-1 block text-xs font-bold tracking-wide text-white/60 uppercase" htmlFor="sound-volume">
          Volume <span className="ml-1 text-white/80">{Math.round(prefs.volume * 100)}%</span>
        </label>
        <input
          id="sound-volume"
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(prefs.volume * 100)}
          onChange={(e) => setPref('volume', Number(e.target.value) / 100)}
          className="h-10 w-full accent-pink-500"
          aria-label="Volume"
        />
        <div className="mt-1 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              sound.unlock();
              sound.setEnabled(true);
              if (!prefs.sound) setPref('sound', true);
              sound.play('correct');
              onToast?.('Played a test sound.');
            }}
          >
            <Icon name="bell" className="h-4 w-4" /> Test effect
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              sound.unlock();
              sound.setMusicEnabled(true);
              if (!prefs.music) setPref('music', true);
              sound.stopMusic();
              sound.playMusic('background');
              onToast?.('Playing the background music.');
            }}
          >
            <Icon name="music" className="h-4 w-4" /> Test background music
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              sound.stopMusic();
              onToast?.('Music stopped.');
            }}
          >
            <Icon name="stop" className="h-3.5 w-3.5" /> Stop music
          </button>
        </div>
        <p className="mt-2 text-xs text-white/45">
          Saved on this device only. Browsers only play audio after your first tap on the page, so sound may stay silent until you tap once.
        </p>
      </div>
    </div>
  );
}

/**
 * Speaker button that opens the sound panel. Shows a muted icon only when both
 * sound effects and music are off.
 */
export function SoundButton({
  className,
  small = false,
  onToast,
}: {
  className?: string;
  small?: boolean;
  onToast?: (msg: string) => void;
}) {
  const { prefs } = usePrefs();
  const [open, setOpen] = useState(false);
  const allOff = !prefs.sound && !prefs.music;
  const icon = allOff || prefs.volume === 0 ? 'mute' : prefs.music ? 'volume' : 'volumeLow';
  const label = allOff ? 'Turn sound on' : prefs.music ? 'Manage sound and music' : 'Manage sound (music off)';
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
        className={
          className ??
          (small
            ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-base'
            : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/8 text-lg hover:bg-white/14')
        }
      >
        <Icon name={icon} className={small ? 'h-4 w-4' : 'h-5 w-5'} />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sound and music"
        subtitle="Turn effects and background music on or off, and set the volume."
      >
        <SoundControls onToast={onToast} />
      </Modal>
    </>
  );
}
