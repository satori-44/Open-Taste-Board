import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clapperboard,
  Copy,
  Download,
  Film,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  Network,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Smartphone,
  Sun,
  Trash2,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CanvasBoard, SectionTab } from '../types/mood';
import {
  ACCENT_PRESETS,
  THEME_PRESETS,
  type AccentColorId,
  type ResolvedThemeTokens,
  type ThemePreference,
  type ThemePresetId,
} from '../utils/themeLogic';
import type { FeelSettings } from '../utils/tactileFeedback';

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
  onExportPng: (scale: 2 | 3) => void;
  isExportingPng?: boolean;
  onShareBoard: () => void;
  onOpenCurator: () => void;
  onOpenCompanion: () => void;
  onOpenCommandPalette: () => void;
  onOpenPresentation: () => void;
  onResetCanvasLayout: () => void;
  isDark: boolean;
  themePref: ThemePreference;
  resolvedTheme: ResolvedThemeTokens;
  onSelectThemePreset: (themeId: ThemePresetId) => void;
  onSelectAccentColor: (accentId: AccentColorId) => void;
  onSelectCustomAccent: (hex: string) => void;
  onToggleTheme: () => void;
  feelSettings: FeelSettings;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  totalCount: number;
  floating?: boolean;
}

const SECTION_LINKS: Array<{ id: SectionTab; label: string; icon: typeof LayoutGrid }> = [
  { id: 'board', label: 'Canvas Boards', icon: LayoutGrid },
  { id: 'feed', label: 'Video Feed', icon: Clapperboard },
  { id: 'image', label: 'Images', icon: ImageIcon },
  { id: 'video', label: 'Videos', icon: Film },
  { id: 'audio', label: 'Audio', icon: Volume2 },
  { id: 'categories', label: 'Categories', icon: FolderOpen },
  { id: 'ontology', label: 'Auto Ontology', icon: Network },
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
  onExportPng,
  isExportingPng = false,
  onShareBoard,
  onOpenCurator,
  onOpenCompanion,
  onOpenCommandPalette,
  onOpenPresentation,
  onResetCanvasLayout,
  isDark,
  themePref,
  resolvedTheme,
  onSelectThemePreset,
  onSelectAccentColor,
  onSelectCustomAccent,
  onToggleTheme,
  feelSettings,
  onToggleSound,
  onToggleHaptics,
  user,
  authReady,
  onSignIn,
  onSignOut,
  totalCount,
  floating = true,
}: StitchTopChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [boardsOpen, setBoardsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(boardTitle);
  const [newBoardName, setNewBoardName] = useState('');

  useEffect(() => {
    if (!boardsOpen && !exportOpen && !themeOpen && !menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBoardsOpen(false);
        setExportOpen(false);
        setThemeOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [boardsOpen, exportOpen, menuOpen, themeOpen]);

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
            ? 'fixed top-0 left-0 right-0 z-40 pointer-events-none'
            : 'sticky top-0 z-40 bg-[var(--sh-glass)] backdrop-blur-xl border-b border-[var(--sh-border)]'
        } px-3.5 sm:px-5 h-16 flex items-center justify-between gap-3 transition-colors duration-200`}
      >
        {/* Left: Stitch Menu pill + Multi-board Switcher pill */}
        <div className="flex items-center gap-2.5 min-w-0 pointer-events-auto relative">
          <button
            type="button"
            onClick={() => {
              setBoardsOpen(false);
              setExportOpen(false);
              setThemeOpen(false);
              setMenuOpen(true);
            }}
            aria-label="Open workspace menu"
            className="stitch-glass sh-press sh-edge-glow w-10 h-10 rounded-full flex items-center justify-center text-[var(--sh-text)] hover:scale-[1.03] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sh-accent)]"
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
              className="stitch-glass px-3.5 py-1.5 text-sm font-medium rounded-full text-[var(--sh-text)] focus:outline-none ring-2 ring-[var(--sh-accent)] w-48 sm:w-64"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setExportOpen(false);
                setThemeOpen(false);
                setBoardsOpen((o) => !o);
              }}
              onDoubleClick={() => {
                setTitleDraft(boardTitle);
                setEditingTitle(true);
                setBoardsOpen(false);
              }}
              aria-expanded={boardsOpen}
              aria-haspopup="menu"
              title="Click to switch boards · Double-click to rename"
              className="stitch-glass sh-press sh-edge-glow inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full text-sm font-semibold text-[var(--sh-text)] hover:border-[var(--sh-accent)]/50 max-w-[190px] sm:max-w-[290px] whitespace-nowrap"
            >
              <span className="truncate">{boardTitle}</span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--sh-muted)] hidden sm:inline">
                {boards.length}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--sh-muted)] shrink-0" />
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
                className="stitch-glass sh-animate-pop fixed top-[64px] left-4 sm:left-16 z-40 w-72 rounded-2xl p-2 text-xs"
              >
                <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--sh-muted)]">
                  <span>Your Mood Boards</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(boardTitle);
                      setEditingTitle(true);
                      setBoardsOpen(false);
                    }}
                    className="text-[var(--sh-accent)] hover:underline font-medium"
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
                        style={
                          isActive
                            ? {
                                backgroundColor: 'var(--sh-accent-soft)',
                                color: 'var(--sh-text)',
                              }
                            : undefined
                        }
                        className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 transition-colors ${
                          isActive
                            ? 'font-semibold'
                            : 'text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/[0.06]'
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
                              <Check className="w-3.5 h-3.5 shrink-0 text-[var(--sh-accent)]" />
                            ) : (
                              <LayoutGrid className="w-3.5 h-3.5 opacity-55 shrink-0" />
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
                  className="mt-1.5 pt-2 border-t border-[var(--sh-border)] flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={newBoardName}
                    onChange={(e) => setNewBoardName(e.target.value)}
                    placeholder="New board name..."
                    aria-label="New board name"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--sh-accent)]"
                  />
                  <button
                    type="submit"
                    className="sh-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] font-medium hover:opacity-90 shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* Right: Command Palette, Present, Theme & Color Selector, Save, Export, Share */}
        <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open command palette (Ctrl+K)"
            title="Search & commands (Ctrl+K)"
            className="stitch-glass sh-press sh-edge-glow hidden sm:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs text-[var(--sh-muted)] hover:text-[var(--sh-text)] hover:border-[var(--sh-accent)]/45 whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="font-mono text-[10px] opacity-75">⌘K</span>
          </button>

          {floating && (
            <button
              type="button"
              onClick={onOpenPresentation}
              aria-label="Present board slideshow"
              title="Present board slideshow"
              className="stitch-glass sh-press sh-edge-glow hidden md:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[var(--sh-text)] hover:border-[var(--sh-accent)]/45 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 text-[var(--sh-accent)]" />
              <span>Present</span>
            </button>
          )}

          {/* Theme & Color Selector Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setBoardsOpen(false);
                setExportOpen(false);
                setThemeOpen((o) => !o);
              }}
              aria-label="Theme and color settings"
              aria-expanded={themeOpen}
              aria-haspopup="dialog"
              title={`Theme: ${resolvedTheme.preset.name}`}
              className={`stitch-glass sh-press sh-edge-glow inline-flex items-center gap-1.5 px-2.5 h-9 rounded-full text-xs font-medium text-[var(--sh-text)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sh-accent)] ${
                themeOpen ? 'ring-2 ring-[var(--sh-accent)]/45' : ''
              }`}
            >
              <span
                aria-hidden="true"
                className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20 flex items-center justify-center overflow-hidden shrink-0"
                style={{ backgroundColor: resolvedTheme.preset.bgHex }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: resolvedTheme.accentHex }}
                />
              </span>
              <Palette className="w-3.5 h-3.5 text-[var(--sh-muted)] hidden sm:block" />
            </button>

            {themeOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setThemeOpen(false)}
                />
                <div
                  role="dialog"
                  aria-label="Theme and color selector"
                  data-testid="theme-selector-popover"
                  className="stitch-glass sh-animate-pop fixed sm:absolute right-3 sm:right-0 top-[64px] sm:top-11 z-50 w-[344px] rounded-[22px] p-4 text-xs space-y-3.5"
                >
                  {/* Surface Theme Grid */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                        Surface Theme
                      </span>
                      <span className="text-[11px] font-medium text-[var(--sh-text)]">
                        {resolvedTheme.preset.name}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5">
                      {THEME_PRESETS.map((preset) => {
                        const isSelected = themePref.themeId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onSelectThemePreset(preset.id)}
                            aria-label={`Use ${preset.name} theme`}
                            aria-pressed={isSelected}
                            title={preset.name}
                            className={`sh-press group flex flex-col items-center gap-1 rounded-xl p-1 transition-all ${
                              isSelected
                                ? 'bg-[var(--sh-accent-soft)] ring-1.5 ring-[var(--sh-accent)]'
                                : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {/* Mini dot-grid & floating card preview swatch */}
                            <span
                              className="relative w-full aspect-[4/3] rounded-lg border overflow-hidden flex items-center justify-center"
                              style={{
                                backgroundColor: preset.bgHex,
                                borderColor: preset.borderCss,
                                backgroundImage: `radial-gradient(circle, ${preset.dotColorCss} 0.8px, transparent 0.8px)`,
                                backgroundSize: '6px 6px',
                              }}
                            >
                              <span
                                className="w-5 h-3.5 rounded-[4px] border shadow-xs"
                                style={{
                                  backgroundColor: preset.surfaceHex,
                                  borderColor: preset.borderCss,
                                }}
                              />
                              {isSelected && (
                                <span
                                  className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center shadow-xs"
                                  style={{
                                    backgroundColor: resolvedTheme.accentHex,
                                    color: resolvedTheme.accentFgHex,
                                  }}
                                >
                                  <Check className="w-2 h-2 stroke-[3]" />
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] font-medium text-[var(--sh-text)] whitespace-nowrap text-center leading-tight">
                              {preset.shortName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-[var(--sh-border)]" />

                  {/* Accent Color Selector */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                        Theme Color
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--sh-muted)]">
                        {resolvedTheme.accentHex}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      {ACCENT_PRESETS.map((accent) => {
                        const swatchHex = resolvedTheme.isDark ? accent.darkHex : accent.lightHex;
                        const fgHex = resolvedTheme.isDark ? accent.darkFgHex : accent.lightFgHex;
                        const active =
                          !resolvedTheme.isCustomAccent && themePref.accentId === accent.id;
                        return (
                          <button
                            key={accent.id}
                            type="button"
                            onClick={() => onSelectAccentColor(accent.id)}
                            aria-label={`Select ${accent.name} accent color`}
                            aria-pressed={active}
                            title={accent.name}
                            style={{ backgroundColor: swatchHex, color: fgHex }}
                            className={`sh-press w-8 h-8 rounded-full flex items-center justify-center border border-black/10 dark:border-white/15 shrink-0 ${
                              active
                                ? 'ring-2 ring-offset-2 ring-[var(--sh-text)] scale-105'
                                : 'opacity-90 hover:opacity-100 hover:scale-105'
                            }`}
                          >
                            {active && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </button>
                        );
                      })}

                      {/* Custom Accent Color Wheel Trigger */}
                      <label
                        title="Pick custom accent color"
                        className={`sh-press relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer border border-black/15 dark:border-white/20 shrink-0 overflow-hidden ${
                          resolvedTheme.isCustomAccent
                            ? 'ring-2 ring-offset-2 ring-[var(--sh-text)] scale-105'
                            : 'hover:scale-105'
                        }`}
                        style={{
                          background: resolvedTheme.isCustomAccent
                            ? resolvedTheme.accentHex
                            : 'conic-gradient(from 0deg, #F43F5E, #F59E0B, #10B981, #3B82F6, #8B5CF6, #F43F5E)',
                        }}
                      >
                        <input
                          type="color"
                          aria-label="Custom theme color"
                          value={resolvedTheme.accentHex}
                          onChange={(e) => onSelectCustomAccent(e.target.value)}
                          className="sr-only"
                        />
                        {resolvedTheme.isCustomAccent ? (
                          <Check
                            className="w-3.5 h-3.5 stroke-[2.5]"
                            style={{ color: resolvedTheme.accentFgHex }}
                          />
                        ) : (
                          <span className="w-2.5 h-2.5 rounded-full bg-white/90 shadow-xs" />
                        )}
                      </label>
                    </div>
                  </div>

                  <div className="border-t border-[var(--sh-border)]" />

                  {/* Tactile Feel & Feedback Toggles */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                        Tactile Feel
                      </span>
                      <span className="text-[10px] text-[var(--sh-muted)]">
                        Audio &amp; haptics
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={feelSettings.soundEnabled}
                        data-tactile="pop"
                        data-testid="toggle-click-sounds"
                        onClick={onToggleSound}
                        className={`sh-press sh-edge-glow flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium ${
                          feelSettings.soundEnabled
                            ? 'bg-[var(--sh-accent-soft)] border-[var(--sh-accent)]/45 text-[var(--sh-text)]'
                            : 'border-[var(--sh-border)] text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {feelSettings.soundEnabled ? (
                            <Volume2 className="w-3.5 h-3.5 text-[var(--sh-accent)]" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5" />
                          )}
                          <span>Click Sounds</span>
                        </span>
                        <span className="font-mono text-[10px] uppercase opacity-75">
                          {feelSettings.soundEnabled ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={feelSettings.hapticsEnabled}
                        data-tactile="pop"
                        data-testid="toggle-haptics"
                        onClick={onToggleHaptics}
                        className={`sh-press sh-edge-glow flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium ${
                          feelSettings.hapticsEnabled
                            ? 'bg-[var(--sh-accent-soft)] border-[var(--sh-accent)]/45 text-[var(--sh-text)]'
                            : 'border-[var(--sh-border)] text-[var(--sh-muted)] hover:text-[var(--sh-text)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Vibrate
                            className={`w-3.5 h-3.5 ${
                              feelSettings.hapticsEnabled ? 'text-[var(--sh-accent)]' : ''
                            }`}
                          />
                          <span>Vibration</span>
                        </span>
                        <span className="font-mono text-[10px] uppercase opacity-75">
                          {feelSettings.hapticsEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {!floating && (
            <button
              type="button"
              onClick={onOpenCompanion}
              aria-label="Open Quick Capture"
              title="Quick Capture & Android Bar"
              className="stitch-glass sh-press hidden sm:inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-xs font-medium text-[var(--sh-text)] hover:border-[var(--sh-accent)]/45 whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Quick Save</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSave}
            className="sh-press sh-edge-glow inline-flex items-center gap-1.5 px-4 h-9 text-xs font-semibold rounded-full bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] hover:opacity-90 shadow-sm whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>

          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => {
                setBoardsOpen(false);
                setThemeOpen(false);
                setExportOpen((o) => !o);
              }}
              disabled={isExportingPng}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              className="stitch-glass sh-press sh-edge-glow inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-medium rounded-full text-[var(--sh-text)] hover:border-[var(--sh-accent)]/45 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isExportingPng ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isExportingPng ? 'Exporting…' : 'Export'}</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>

            {exportOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setExportOpen(false)}
                />
                <div
                  role="menu"
                  aria-label="Export options"
                  className="stitch-glass sh-animate-pop absolute right-0 top-11 z-40 w-56 rounded-2xl p-1.5 text-xs"
                >
                  <p className="px-2.5 py-1 text-[11px] font-medium text-[var(--sh-muted)]">
                    Export board
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportPng(2);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/[0.08]"
                  >
                    <span className="flex items-center gap-2">
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--sh-accent)]" />
                      <span className="font-medium">High-res PNG</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--sh-muted)]">
                      2x
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportPng(3);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/[0.08]"
                  >
                    <span className="flex items-center gap-2">
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--sh-accent)]" />
                      <span className="font-medium">Ultra PNG</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--sh-muted)]">
                      3x
                    </span>
                  </button>
                  <div className="my-1 border-t border-[var(--sh-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportBoard();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2 text-[var(--sh-muted)] hover:text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/[0.08]"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>JSON Backup</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onShareBoard}
            className="stitch-glass sh-press sh-edge-glow hidden lg:inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-medium rounded-full text-[var(--sh-text)] hover:border-[var(--sh-accent)]/45 whitespace-nowrap shrink-0"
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
              className="sh-press sh-edge-glow w-9 h-9 rounded-full text-xs font-semibold flex items-center justify-center shadow-sm hover:scale-105 shrink-0"
              style={{
                backgroundColor: user ? '#E11D48' : 'var(--sh-accent)',
                color: user ? '#FFFFFF' : 'var(--sh-accent-fg)',
              }}
            >
              {userInitial}
            </button>
          )}
        </div>
      </header>

      {/* Top-left floating Curator pill */}
      {floating && (
        <button
          type="button"
          onClick={onOpenCurator}
          aria-label="Open Curator assistant"
          title="Open Curator assistant"
          className="stitch-glass sh-press sh-edge-glow fixed top-[70px] left-3.5 sm:left-5 z-20 w-11 h-11 rounded-2xl flex items-center justify-center hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sh-accent)]"
        >
          <span className="w-6 h-4 rounded-full bg-[var(--sh-text)] flex items-center justify-end gap-[3px] pr-1">
            <span className="w-[3px] h-[3px] rounded-full bg-[var(--sh-surface)]" />
            <span className="w-[3px] h-[3px] rounded-full bg-[var(--sh-surface)]" />
          </span>
        </button>
      )}

      {/* Slide-out Workspace Navigation Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[3px] flex"
          onClick={() => setMenuOpen(false)}
        >
          <aside
            role="dialog"
            aria-label="Stillhouse navigation menu"
            onClick={(e) => e.stopPropagation()}
            className="sh-animate-drawer-left w-72 max-w-[85vw] h-full bg-[var(--sh-surface)] border-r border-[var(--sh-border)] shadow-2xl flex flex-col p-5"
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="font-display text-xl font-semibold text-[var(--sh-text)]">
                  Stillhouse
                </p>
                <p className="text-xs text-[var(--sh-muted)] font-mono tabular-nums">
                  {totalCount} saved · {boards.length} {boards.length === 1 ? 'board' : 'boards'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close workspace menu"
                className="sh-press p-2 rounded-xl text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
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
                    style={
                      active
                        ? { backgroundColor: 'var(--sh-accent-soft)', color: 'var(--sh-text)' }
                        : undefined
                    }
                    className={`sh-press w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                      active
                        ? 'font-semibold'
                        : 'text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--sh-accent)]' : ''}`} />
                    <span>{link.label}</span>
                  </button>
                );
              })}

              {/* Quick Boards list inside menu */}
              <div className="my-4 border-t border-[var(--sh-border)] pt-3">
                <div className="px-3 mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--sh-muted)]">
                  <span>Boards</span>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateBoard(`Board ${boards.length + 1}`);
                      setMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-0.5 text-[var(--sh-accent)] hover:underline font-semibold"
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
                          ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--sh-text)] font-semibold'
                          : 'text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5'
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

              <div className="my-3 border-t border-[var(--sh-border)]" />

              <button
                type="button"
                onClick={() => {
                  onOpenCommandPalette();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]"
              >
                <span className="flex items-center gap-3">
                  <Search className="w-4 h-4 shrink-0" />
                  <span>Command Palette</span>
                </span>
                <span className="text-[10px] font-mono opacity-60">Ctrl+K</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenPresentation();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span>Present Slideshow</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportPng(2);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]"
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>Export Board as PNG</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenCompanion();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]"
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
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset Board Layout</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[var(--sh-text)]"
              >
                <span className="flex items-center gap-3">
                  {isDark ? <Sun className="w-4 h-4 shrink-0 text-[#FBBF24]" /> : <Moon className="w-4 h-4 shrink-0" />}
                  <span>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
                </span>
                <span className="text-[11px] font-mono opacity-65">
                  {resolvedTheme.preset.shortName}
                </span>
              </button>
            </nav>

            {authReady && (
              <div className="pt-4 border-t border-[var(--sh-border)]">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      setMenuOpen(false);
                    }}
                    className="sh-press w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--sh-border)] text-[var(--sh-text)] hover:bg-black/5 dark:hover:bg-white/5"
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
                    className="sh-press w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium bg-[var(--sh-accent)] text-[var(--sh-accent-fg)] hover:opacity-90"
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
