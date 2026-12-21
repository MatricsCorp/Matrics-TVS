import { LayoutDashboard, Sparkles } from 'lucide-react';

export type LandingVariant = 'ride_next' | 'classic';

interface LandingStyleSwitcherProps {
  variant: LandingVariant;
  onChangeVariant: (next: LandingVariant) => void;
  onOpenErp: () => void;
}

export function LandingStyleSwitcher({
  variant,
  onChangeVariant,
  onOpenErp,
}: LandingStyleSwitcherProps) {
  return (
    <div
      role="region"
      aria-label="Landing page style switcher"
      className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-1 p-1 rounded-full bg-[#07143a]/92 text-white border border-white/15 shadow-xl backdrop-blur-md no-print"
    >
      <span className="hidden sm:inline-flex items-center gap-1 pl-2.5 pr-1 text-[11px] font-medium text-slate-300 whitespace-nowrap shrink-0">
        <Sparkles className="w-3 h-3 text-[#fda4b6]" />
        View
      </span>
      <button
        type="button"
        onClick={() => onChangeVariant('ride_next')}
        aria-pressed={variant === 'ride_next'}
        className={`px-3 py-1.5 text-[11px] font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
          variant === 'ride_next'
            ? 'bg-[#d91b38] text-white shadow-sm'
            : 'text-slate-200 hover:text-white hover:bg-white/10'
        }`}
      >
        Ride the Next
      </button>
      <button
        type="button"
        onClick={() => onChangeVariant('classic')}
        aria-pressed={variant === 'classic'}
        className={`px-3 py-1.5 text-[11px] font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
          variant === 'classic'
            ? 'bg-[#d91b38] text-white shadow-sm'
            : 'text-slate-200 hover:text-white hover:bg-white/10'
        }`}
      >
        Classic
      </button>
      <span className="h-4 w-px bg-white/20 mx-0.5" aria-hidden="true" />
      <button
        type="button"
        onClick={onOpenErp}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-full text-slate-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
        title="Open Apex TVS 3S Dealership ERP Console"
      >
        <LayoutDashboard className="w-3 h-3 text-[#fda4b6]" />
        <span>ERP</span>
      </button>
    </div>
  );
}
