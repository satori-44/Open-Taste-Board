import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  LogIn,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  Share2,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CanvasBoard, SectionTab } from '../types/mood';

interface StitchTopChromeProps {
  boards: CanvasBoard[];
  activeBoardId: string;
  boardTitle: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: (title: string) => void;
  onDuplicateBoard: (boardId: string) => void;
  onDeleteBoard: (boardId: string) => void;
  onChangeBoardTitle: (title: string) => void;
  activeSection: SectionTab;
  onSelectSection: (sec: SectionTab) => void;
  onOpenSave: () => void;
  onExportBoard: () => void;
  onShareBoard: () => void;
  onOpenCurator: () => void;
  onOpenCompanion: () => void;
  onResetCanvasLayout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  totalCount: number;
  floating?: boolean;
}

const SECTION_LINKS: Array<{ id: SectionTab; label: string; icon: typeof LayoutGrid }> = [
  { id: 'board', label: 'Canvas Boards', icon: LayoutGrid },
  { id: 'image', label: 'Images', icon: ImageIcon },
  { id: 'video', label: 'Videos', icon: Film },
  { id: 'audio', label: 'Audio', icon: Volume2 },
  { id: 'categories', label: 'Categories', icon: FolderOpen },
];

export function StitchTopChrome({
  boards,
  activeBoardId,
  boardTitle,
  onSelectBoard,
  onCreateBoard,
  onDuplicateBoard,
  onDeleteBoard,
  onChangeBoardTitle,
  activeSection,
  onSelectSection,
  onOpenSave,
  onExportBoard,
  onShareBoard,
  onOpenCurator,
  onOpenCompanion,
  onResetCanvasLayout,
  isDark,
  onToggleTheme,
  user,
  authReady,
  onSignIn,
  onSignOut,
  totalCount,
  floating = true,
}: StitchTopChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [boardsOpen, setBoardsOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(boardTitle);
  const [newBoardName, setNewBoardName] = useState('');

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean) onChangeBoardTitle(clean);
    else setTitleDraft(boardTitle);
    setEditingTitle(false);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newBoardName.trim() || `Board ${boards.length + 1}`;
    onCreateBoard(name);
    setNewBoardName('');
    setBoardsOpen(false);
  };

  const userInitial = (user?.displayName || user?.email || 'S').charAt(0).toUpperCase();

  return (
    <>
      <header
        className={`${
          floating
            ? 'fixed top-0 left-0 right-0 z-30 pointer-events-none'
            : 'sticky top-0 z-30 bg-[#F5F5F8]/92 dark:bg-[#0B0B0F]/92 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.09]'
        } px-3.5 sm:px-5 h-16 flex items-center justify-between gap-3`}
      >
        {/* Left: Stitch Menu pill + Multi-board Switcher pill */}
        <div className="flex items-center gap-2.5 min-w-0 pointer-events-auto relative">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open workspace menu"
            className="stitch-glass w-10 h-10 rounded-full flex items-center justify-center text-[#141413] dark:text-[#F4F4F5] hover:scale-[1.03] transition-transform shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5E5CE6]"
          >
            <List className="w-4 h-4" />
          </button>

          {editingTitle ? (
            <input
              type="text"
              value={titleDraft}
              autoFocus
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setTitleDraft(boardTitle);
                  setEditingTitle(false);
                }
              }}
              aria-label="Board title"
              className="stitch-glass px-3 py-1.5 text-sm font-medium rounded-full text-[#141413] dark:text-[#F4F4F5] focus:outline-none ring-2 ring-[#5E5CE6] w-48 sm:w-64"
            />
          ) : (
            <button
              type="button"
              onClick={() => setBoardsOpen((o) => !o)}
              onDoubleClick={() => {
                setTitleDraft(boardTitle);
                setEditingTitle(true);
                setBoardsOpen(false);
              }}
              aria-expanded={boardsOpen}
              aria-haspopup="menu"
              title="Click to switch boards · Double-click to rename"
              className="stitch-glass inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full text-sm font-semibold text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]/60 transition-colors max-w-[190px] sm:max-w-[290px] whitespace-nowrap"
            >
              <span className="truncate">{boardTitle}</span>
              <span className="text-[11px] font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] hidden sm:inline">
                {boards.length}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA] shrink-0" />
            </button>
          )}

          {/* Multi-board Switcher Popover */}
          {boardsOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setBoardsOpen(false)}
              />
              <div
                role="menu"
                aria-label="Switch mood board"
                className="stitch-glass fixed top-[62px] left-4 sm:left-16 z-40 w-72 rounded-2xl p-2 text-xs"
              >
                <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  <span>Your Mood Boards</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(boardTitle);
                      setEditingTitle(true);
                      setBoardsOpen(false);
                    }}
                    className="text-[#5E5CE6] dark:text-[#8E8BFF] hover:underline"
                  >
                    Rename current
                  </button>
                </div>

                <div className="space-y-0.5 max-h-56 overflow-y-auto py-1">
                  {boards.map((board) => {
                    const isActive = board.id === activeBoardId;
                    const itemCount = Object.keys(board.layouts).length;
                    return (
                      <div
                        key={board.id}
                        className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 transition-colors ${
                          isActive
                            ? 'bg-[#5E5CE6]/12 dark:bg-[#7B78FF]/18 text-[#4338CA] dark:text-[#B4B2FF]'
                            : 'text-[#141413] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectBoard(board.id);
                            setBoardsOpen(false);
                          }}
                          className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {isActive ? (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <LayoutGrid className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            )}
                            <span className="font-medium truncate">{board.title}</span>
                          </span>
                          <span className="font-mono text-[10px] opacity-65 tabular-nums shrink-0">
                            {itemCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onDuplicateBoard(board.id);
                            setBoardsOpen(false);
                          }}
                          aria-label={`Duplicate ${board.title}`}
                          title="Duplicate board"
                          className="p-1 rounded-md opacity-0 group-hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-opacity"
                        >
                          <Copy className="w-3 h-3" />
                        </button>

                        {boards.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteBoard(board.id)}
                            aria-label={`Delete ${board.title}`}
                            title="Delete board"
                            className="p-1 rounded-md opacity-0 group-hover:opacity-100 text-red-500 hover:bg-red-500/10 transition-opacity"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleCreate}
                  className="mt-1.5 pt-2 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={newBoardName}
                    onChange={(e) => setNewBoardName(e.target.value)}
                    placeholder="New board name..."
                    aria-label="New board name"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-[#141413] dark:text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:ring-1 focus:ring-[#5E5CE6]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#141413] dark:bg-[#F4F4F5] text-white dark:text-[#141413] font-medium hover:opacity-90 shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* Right: Visible Light/Dark toggle + Stitch Floating Action Pills */}
        <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
          {/* Instant 1-click Dark Mode toggle right in the top bar */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="stitch-glass w-9 h-9 rounded-full flex items-center justify-center text-[#141413] dark:text-[#F4F4F5] hover:scale-[1.05] transition-transform shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5E5CE6]"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#FBBF24]" /> : <Moon className="w-4 h-4" />}
          </button>

          {!floating && (
            <button
              type="button"
              onClick={onOpenCompanion}
              aria-label="Open Quick Capture"
              title="Quick Capture & Android Bar"
              className="stitch-glass hidden sm:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]/60 transition-colors whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Quick Save</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSave}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold rounded-full bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 transition-opacity shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={onExportBoard}
            className="stitch-glass hidden md:inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-medium rounded-full text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={onShareBoard}
            className="stitch-glass hidden lg:inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-medium rounded-full text-[#141413] dark:text-[#F4F4F5] hover:border-[#5E5CE6]/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>

          {authReady && (
            <button
              type="button"
              onClick={user ? onSignOut : onSignIn}
              title={user ? `Signed in as ${user.displayName || user.email} — click to sign out` : 'Sign in with Google to sync'}
              aria-label={user ? 'Sign out' : 'Sign in'}
              className={`w-9 h-9 rounded-full text-xs font-semibold flex items-center justify-center shadow-sm transition-transform hover:scale-105 shrink-0 ${
                user
                  ? 'bg-[#E11D48] text-white'
                  : 'bg-[#5E5CE6] dark:bg-[#7B78FF] text-white'
              }`}
            >
              {userInitial}
            </button>
          )}
        </div>
      </header>

      {/* Top-left floating Curator pill matching Stitch's iconic companion button */}
      {floating && (
        <button
          type="button"
          onClick={onOpenCurator}
          aria-label="Open Curator assistant"
          title="Open Curator assistant"
          className="stitch-glass fixed top-[70px] left-3.5 sm:left-5 z-20 w-11 h-11 rounded-2xl flex items-center justify-center hover:scale-[1.04] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5E5CE6]"
        >
          <span className="w-6 h-4 rounded-full bg-[#1C1C1E] dark:bg-[#F4F4F5] flex items-center justify-end gap-[3px] pr-1">
            <span className="w-[3px] h-[3px] rounded-full bg-white dark:bg-[#1C1C1E]" />
            <span className="w-[3px] h-[3px] rounded-full bg-white dark:bg-[#1C1C1E]" />
          </span>
        </button>
      )}

      {/* Slide-out Workspace Navigation Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex"
          onClick={() => setMenuOpen(false)}
        >
          <aside
            role="dialog"
            aria-label="Stillhouse navigation menu"
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#131319] border-r border-black/[0.08] dark:border-white/[0.09] shadow-2xl flex flex-col p-5"
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="font-display text-xl font-semibold text-[#141413] dark:text-[#F4F4F5]">
                  Stillhouse
                </p>
                <p className="text-xs text-[#78716C] dark:text-[#A1A1AA] font-mono tabular-nums">
                  {totalCount} saved · {boards.length} {boards.length === 1 ? 'board' : 'boards'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close workspace menu"
                className="p-2 rounded-lg text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav aria-label="Main sections" className="space-y-1 flex-1 overflow-y-auto pr-0.5">
              {SECTION_LINKS.map((link) => {
                const Icon = link.icon;
                const active = activeSection === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(link.id);
                      setMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#5E5CE6]/12 dark:bg-[#7B78FF]/20 text-[#4338CA] dark:text-[#B4B2FF]'
                        : 'text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#141413] dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{link.label}</span>
                  </button>
                );
              })}

              {/* Quick Boards list inside menu */}
              <div className="my-4 border-t border-black/[0.08] dark:border-white/[0.08] pt-3">
                <div className="px-3 mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  <span>Boards</span>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateBoard(`Board ${boards.length + 1}`);
                      setMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-0.5 text-[#5E5CE6] dark:text-[#8E8BFF] hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </div>
                <div className="space-y-0.5">
                  {boards.map((board) => (
                    <button
                      key={board.id}
                      type="button"
                      onClick={() => {
                        onSelectBoard(board.id);
                        onSelectSection('board');
                        setMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors ${
                        board.id === activeBoardId && activeSection === 'board'
                          ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[#141413] dark:text-[#F4F4F5] font-semibold'
                          : 'text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <span className="truncate">{board.title}</span>
                      <span className="font-mono text-[10px] opacity-60 tabular-nums">
                        {Object.keys(board.layouts).length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="my-3 border-t border-black/[0.08] dark:border-white/[0.08]" />

              <button
                type="button"
                onClick={() => {
                  onOpenCompanion();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#141413] dark:hover:text-[#F4F4F5]"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Quick Save & Android Bar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetCanvasLayout();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#141413] dark:hover:text-[#F4F4F5]"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset Board Layout</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#57534E] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#141413] dark:hover:text-[#F4F4F5]"
              >
                <span className="flex items-center gap-3">
                  {isDark ? <Sun className="w-4 h-4 shrink-0 text-[#FBBF24]" /> : <Moon className="w-4 h-4 shrink-0" />}
                  <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                </span>
                <span className="text-[11px] font-mono opacity-60">
                  {isDark ? 'ON' : 'OFF'}
                </span>
              </button>
            </nav>

            {authReady && (
              <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.08]">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border border-black/[0.1] dark:border-white/[0.12] text-[#141413] dark:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out ({user.displayName?.split(' ')[0] || 'Account'})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSignIn();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium bg-[#5E5CE6] dark:bg-[#7B78FF] text-white hover:opacity-90"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign in to sync library</span>
                  </button>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
