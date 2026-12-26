import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ConsoleButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'subtle'
  | 'danger'
  | 'dark-glass';

export type ConsoleButtonSize = 'sm' | 'md' | 'icon';

const VARIANT_CLASSES: Record<ConsoleButtonVariant, string> = {
  primary:
    'bg-[#0D6E66] hover:bg-[#09564F] text-white border border-transparent shadow-xs',
  secondary:
    'bg-white hover:bg-slate-50 text-[#0F172A] border border-slate-200 hover:border-slate-300 shadow-2xs',
  soft:
    'bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 text-[#0D6E66] border border-[#99F6E4]',
  subtle:
    'bg-slate-100 hover:bg-slate-200/80 text-[#334155] border border-transparent',
  danger:
    'bg-white hover:bg-red-50 text-[#DC2626] border border-red-200 hover:border-red-300',
  'dark-glass':
    'bg-white/12 hover:bg-white/20 text-white border border-white/20',
};

const SIZE_CLASSES: Record<ConsoleButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs gap-1.5',
  md: 'h-10 px-4 text-xs sm:text-sm gap-2',
  icon: 'w-9 h-9 p-0 justify-center',
};

interface ConsoleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ConsoleButtonVariant;
  size?: ConsoleButtonSize;
}

export function ConsoleButton({
  variant = 'secondary',
  size = 'sm',
  className = '',
  type = 'button',
  ...props
}: ConsoleButtonProps) {
  return (
    <button
      type={type}
      className={`nexus-btn inline-flex items-center justify-center rounded-xl font-bold whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}

interface FilterPillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export function FilterPill({
  active = false,
  className = '',
  type = 'button',
  ...props
}: FilterPillProps) {
  return (
    <button
      type={type}
      className={`nexus-btn h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
        active
          ? 'bg-[#0D6E66] text-white border border-[#0D6E66] shadow-2xs'
          : 'bg-white text-[#475569] border border-slate-200 hover:border-[#0D6E66]/60 hover:text-[#0D6E66]'
      } ${className}`}
      {...props}
    />
  );
}

export type KpiTone = 'slate' | 'emerald' | 'amber' | 'rose' | 'sky';

const KPI_TONE_STYLES: Record<
  KpiTone,
  { bar: string; value: string; sub: string; iconBox: string }
> = {
  slate: {
    bar: 'bg-slate-700',
    value: 'text-[#0F172A]',
    sub: 'text-[#64748B]',
    iconBox: 'bg-slate-100 text-slate-700 border-slate-200/80',
  },
  emerald: {
    bar: 'bg-[#0D6E66]',
    value: 'text-[#0D6E66]',
    sub: 'text-[#0F766E]',
    iconBox: 'bg-[#F0FDFA] text-[#0D6E66] border-[#CCFBF1]',
  },
  amber: {
    bar: 'bg-amber-500',
    value: 'text-amber-600',
    sub: 'text-amber-700',
    iconBox: 'bg-amber-50 text-amber-600 border-amber-200/80',
  },
  rose: {
    bar: 'bg-[#DC2626]',
    value: 'text-[#DC2626]',
    sub: 'text-[#B91C1C]',
    iconBox: 'bg-red-50 text-[#DC2626] border-red-200/80',
  },
  sky: {
    bar: 'bg-[#0068FF]',
    value: 'text-[#0068FF]',
    sub: 'text-[#1D4ED8]',
    iconBox: 'bg-blue-50 text-[#0068FF] border-blue-200/80',
  },
};

interface KpiCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
  subtext?: string;
  tone?: KpiTone;
  icon?: ReactNode;
  onClick?: () => void;
  compact?: boolean;
}

export function KpiCard({
  label,
  value,
  unit,
  subtext,
  tone = 'slate',
  icon,
  onClick,
  compact = false,
}: KpiCardProps) {
  const styles = KPI_TONE_STYLES[tone];
  const baseClass = `nexus-surface rounded-2xl relative overflow-hidden text-left w-full ${
    compact ? 'p-4' : 'p-5'
  } ${onClick ? 'nexus-card-lift hover:border-[#0D6E66]/50 cursor-pointer' : ''}`;

  const content = (
    <>
      <span className={`absolute top-0 inset-x-0 h-[3px] ${styles.bar}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#64748B] truncate">
            {label}
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
            <span
              className={`${
                compact ? 'text-2xl' : 'text-[26px] sm:text-[28px]'
              } font-extrabold leading-none tracking-tight nexus-num ${styles.value}`}
            >
              {value}
            </span>
            {unit && (
              <span className="text-xs font-semibold text-[#64748B]">{unit}</span>
            )}
          </div>
          {subtext && (
            <p className={`mt-2 text-xs font-medium truncate ${styles.sub}`}>
              {subtext}
            </p>
          )}
        </div>
        {icon && (
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconBox}`}
          >
            {icon}
          </div>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }
  return <div className={baseClass}>{content}</div>;
}
