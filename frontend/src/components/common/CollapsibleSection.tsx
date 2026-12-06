import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface CollapsibleSectionProps {
  storageKey: string;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  accentClassName?: string;
  children: React.ReactNode;
}

/**
 * Reusable dropdown accordion wrapper for Options Desk sections so mobile and desktop users
 * can expand/collapse any module cleanly while still seeing key live status in the header.
 */
export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  storageKey,
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = true,
  accentClassName = 'border-purple-400/20 reflect-card',
  children,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`autopilot_section_${storageKey}`);
      return saved !== null ? saved === 'true' : defaultOpen;
    } catch {
      return defaultOpen;
    }
  });

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(`autopilot_section_${storageKey}`, String(next));
      } catch {}
      return next;
    });
  };

  return (
    <div className={`rounded-2xl border shadow-lg overflow-hidden transition-all ${accentClassName}`}>
      <button
        type="button"
        onClick={handleToggle}
        className="w-full px-3.5 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <span className="shrink-0">{icon}</span>}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs sm:text-sm font-bold text-white truncate">{title}</span>
              {badge}
            </div>
            {subtitle && (
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        <span className="p-1.5 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300 shrink-0">
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-purple-400/15 p-2.5 sm:p-4 space-y-3 animate-fade-in">
          {children}
        </div>
      )}
    </div>
  );
};
