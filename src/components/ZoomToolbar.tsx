import {
  LogIn,
  LogOut,
  MessageSquare,
  Minus,
  Moon,
  Plus,
  Search,
  Smartphone,
  Sun,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatZoomPercent } from '../utils/moodLogic';

interface ZoomToolbarProps {
  boardZoom: number;
  onZoomChange: (zoom: number) => void;
  onZoomStep: (dir: 'in' | 'out') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenCurator: () => void;
  onOpenCompanion: () => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  totalCount: number;
}

export function ZoomToolbar({
  boardZoom,
  onZoomChange,
  onZoomStep,
  searchQuery,
  onSearchChange,
  isDark,
  onToggleTheme,
  onOpenCurator,
  onOpenCompanion,
  user,
  authReady,
  onSignIn,
  onSignOut,
  totalCount,
}: ZoomToolbarProps) {
  return (
    <div className="border-b border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2] dark:bg-[#0B0B0C]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Search + count */}
        <div className="flex items-center gap-4 flex-1 min-w-[210px] max-w-md">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search feelings, reflections, titles..."
              aria-label="Search saved mood board items"
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-[#141416] border border-[#E5E3DD] dark:border-[#27272A] rounded-lg text-[#141413] dark:text-[#F4F4F5] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            />
          </div>
          <span className="hidden lg:inline text-xs font-mono tabular-nums text-[#78716C] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
            {totalCount} {totalCount === 1 ? 'item' : 'items'}
          </span>
        </div>

        {/* Zoom controls */}
        <div
          className="flex items-center gap-2 bg-white dark:bg-[#141416] border border-[#E5E3DD] dark:border-[#27272A] rounded-lg px-2 py-1"
          role="group"
          aria-label="Board zoom controls"
        >
          <button
            type="button"
            onClick={() => onZoomStep('out')}
            aria-label="Zoom out board"
            disabled={boardZoom <= 0.5}
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5] hover:bg-[#F6F5F2] dark:hover:bg-[#27272A] disabled:opacity-35 transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.05}
            value={boardZoom}
            onChange={(e) => onZoomChange(parseFloat(e.target.value))}
            aria-label="Board zoom level"
            className="w-20 sm:w-24 accent-[#2563EB] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => onZoomStep('in')}
            aria-label="Zoom in board"
            disabled={boardZoom >= 2}
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5] hover:bg-[#F6F5F2] dark:hover:bg-[#27272A] disabled:opacity-35 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(1)}
            aria-label="Reset board zoom to 100%"
            className="px-2 py-0.5 text-xs font-mono tabular-nums text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5] border-l border-[#E5E3DD] dark:border-[#27272A] whitespace-nowrap"
          >
            {formatZoomPercent(boardZoom)}
          </button>
        </div>

        {/* Workspace utility actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCompanion}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] text-[#141413] dark:text-[#F4F4F5] hover:border-[#2563EB]/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Android Bar</span>
          </button>

          <button
            type="button"
            onClick={onOpenCurator}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] text-[#141413] dark:text-[#F4F4F5] hover:border-[#2563EB]/60 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Curator</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5] transition-colors shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {authReady && (
            user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${user.displayName || user.email || 'Account'}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E3DD] dark:border-[#27272A] bg-white dark:bg-[#141416] text-[#141413] dark:text-[#F4F4F5] hover:opacity-80 transition-opacity whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#2563EB]/40 bg-[#2563EB]/5 text-[#1D4ED8] dark:text-[#60A5FA] hover:bg-[#2563EB]/10 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in</span>
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
