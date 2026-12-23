import { TEAM_COLORS, TEAM_ICONS, TEAM_QUICK_ICONS } from '../../shared/types';
import { TeamGlyph } from './Icon';
import { cn } from './ui';

/** Shared colour swatches and custom colour picker for team editors. */
export function TeamColourPicker({
  teamName,
  color,
  onChange,
}: {
  teamName: string;
  color: string;
  onChange: (color: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[0.68rem] font-extrabold tracking-[0.2em] text-white/45 uppercase">Colour</div>
      <div className="flex flex-wrap items-center gap-2">
        {TEAM_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            aria-pressed={color.toUpperCase() === c}
            onClick={() => onChange(c)}
            className={cn('h-8 w-8 rounded-full border-2 transition-transform sm:h-9 sm:w-9', color.toUpperCase() === c ? 'scale-110 border-white' : 'border-transparent opacity-80')}
            style={{ background: c }}
          />
        ))}
        <label
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/8 px-2.5 text-xs font-bold text-white/75 hover:bg-white/14 sm:h-9"
          title="Pick any colour"
        >
          <input
            type="color"
            aria-label={`Custom colour for ${teamName}`}
            value={color.toLowerCase()}
            onChange={(e) => onChange(e.target.value)}
            className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0"
          />
          Custom
        </label>
      </div>
    </div>
  );
}

function IconButton({ icon, selected, onChange }: { icon: string; selected: boolean; onChange: (icon: string) => void }) {
  return (
    <button
      type="button"
      aria-label={`Icon ${icon}`}
      aria-pressed={selected}
      onClick={() => onChange(icon)}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-xl font-black sm:h-9 sm:w-9',
        selected ? 'bg-white text-[#0B1026] shadow-md' : 'bg-white/8 text-white/70 hover:bg-white/14',
      )}
    >
      <TeamGlyph icon={icon} />
    </button>
  );
}

/** Shared vector icon picker for team editors, with a quick-picks row. */
export function TeamIconPicker({ icon, onChange }: { icon: string; onChange: (icon: string) => void }) {
  const moreIcons = TEAM_ICONS.filter((ic) => !TEAM_QUICK_ICONS.includes(ic));
  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[0.68rem] font-extrabold tracking-[0.2em] text-white/45 uppercase">Quick picks</span>
        <span className="text-[0.68rem] font-bold text-white/35">{TEAM_ICONS.length} icons</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {TEAM_QUICK_ICONS.map((ic) => (
          <IconButton key={ic} icon={ic} selected={icon === ic} onChange={onChange} />
        ))}
      </div>
      <div className="mt-3 mb-1.5 text-[0.68rem] font-extrabold tracking-[0.2em] text-white/45 uppercase">More icons</div>
      <div className="flex max-h-52 flex-wrap gap-1.5 overflow-y-auto pr-1 sm:max-h-60">
        {moreIcons.map((ic) => (
          <IconButton key={ic} icon={ic} selected={icon === ic} onChange={onChange} />
        ))}
      </div>
    </div>
  );
}
