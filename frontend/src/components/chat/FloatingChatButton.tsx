import React, { useState } from 'react';
import { Sparkles, Mic, X } from 'lucide-react';

interface FloatingChatButtonProps {
  onClick: () => void;
  onOpenVoice?: () => void;
  isOpen: boolean;
}

/**
 * Single compact corner orb trigger so bottom-right financial metrics are never occluded.
 */
export const FloatingChatButton: React.FC<FloatingChatButtonProps> = ({ onClick, onOpenVoice, isOpen }) => {
  const [expanded, setExpanded] = useState(false);
  if (isOpen) return null;

  return (
    <div className="hidden md:flex fixed right-4 bottom-5 z-40 flex-col items-end gap-2">
      {expanded && (
        <div className="flex flex-col gap-1.5 p-1.5 rounded-2xl bg-[#09051a]/95 border border-white/10 backdrop-blur-xl shadow-2xl animate-fade-in">
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onClick();
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-[#f4f0ff] hover:bg-[#9382ff]/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#ba9cff]" />
            <span>AI Copilot</span>
          </button>
          {onOpenVoice && (
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onOpenVoice();
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-[#f4f0ff] hover:bg-[#9382ff]/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5 text-[#ba9cff]" />
              <span>Voice Mode</span>
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => (onOpenVoice ? setExpanded((p) => !p) : onClick())}
        className="w-10 h-10 rounded-full reflect-btn flex items-center justify-center text-[#f4f0ff] shadow-2xl cursor-pointer"
        title="AutoPilot AI Assistant"
      >
        {expanded ? <X className="w-4 h-4" /> : <Sparkles className="w-4 h-4 text-[#ba9cff]" />}
      </button>
    </div>
  );
};
