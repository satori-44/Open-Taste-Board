import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Library,
  Moon,
  Network,
  Palette,
  Play,
  Plus,
  Search,
  Sparkles,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import type { CanvasBoard, MoodCategory, MoodItem, SectionTab } from '../types/mood';
import { needsReflectionNote } from '../utils/moodLogic';
import { THEME_PRESETS, type ThemePresetId } from '../utils/themeLogic';

interface CommandEntry {
  id: string;
  section: 'Quick Actions' | 'Mood Boards' | 'Saved Items';
  label: string;
  subtitle?: string;
  keywords?: string;
  icon: typeof LayoutGrid;
  accentHex?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: MoodItem[];
  categories: MoodCategory[];
  boards: CanvasBoard[];
  activeBoardId: string;
  isDark: boolean;
  activeThemeId?: ThemePresetId;
  onSelectThemePreset?: (themeId: ThemePresetId) => void;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: (title: string) => void;
  onSelectSection: (section: SectionTab) => void;
  onFocusItem: (itemId: string) => void;
  onOpenArchivePicker: () => void;
  onOpenPresentation: () => void;
  onOpenSave: () => void;
  onToggleTheme: () => void;
  onExportPng: (scale: 2 | 3) => void;
  onFilterMissingReflection: () => void;
}

export function CommandPalette({
  open,
  onClose,
  items,
  categories,
  boards,
  activeBoardId,
  isDark,
  activeThemeId,
  onSelectThemePreset,
  onSelectBoard,
  onCreateBoard,
  onSelectSection,
  onFocusItem,
  onOpenArchivePicker,
  onOpenPresentation,
  onOpenSave,
  onToggleTheme,
  onExportPng,
  onFilterMissingReflection,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const missingCount = useMemo(
    () => items.filter((it) => needsReflectionNote(it)).length,
    [items]
  );

  const allEntries = useMemo<CommandEntry[]>(() => {
    const actions: CommandEntry[] = [
      {
        id: 'act-present',
        section: 'Quick Actions',
        label: 'Present active board',
        subtitle: 'Full-screen slideshow mode',
        keywords: 'slideshow play present fullscreen cinema',
        icon: Play,
        onSelect: onOpenPresentation,
      },
      {
        id: 'act-archive',
        section: 'Quick Actions',
        label: 'Add items from Archive',
        subtitle: 'Place existing library items onto this board',
        keywords: 'library picker pull add existing blank',
        icon: Library,
        onSelect: onOpenArchivePicker,
      },
      {
        id: 'act-save',
        section: 'Quick Actions',
        label: 'Save new item or link',
        subtitle: 'Quick-save or add reflection',
        keywords: 'new upload url add create',
        icon: Plus,
        onSelect: onOpenSave,
      },
      {
        id: 'act-new-board',
        section: 'Quick Actions',
        label: `Create new board`,
        subtitle: `Board ${boards.length + 1}`,
        keywords: 'board workspace blank canvas new',
        icon: LayoutGrid,
        onSelect: () => onCreateBoard(`Board ${boards.length + 1}`),
      },
      {
        id: 'act-export-png',
        section: 'Quick Actions',
        label: 'Export board as PNG (2×)',
        subtitle: 'High-resolution snapshot with notes & connectors',
        keywords: 'download image png screenshot export',
        icon: Download,
        onSelect: () => onExportPng(2),
      },
      {
        id: 'act-theme',
        section: 'Quick Actions',
        label: isDark ? 'Switch to light mode' : 'Switch to dark mode',
        subtitle: 'Toggle canvas appearance',
        keywords: 'theme dark light color mode',
        icon: isDark ? Sun : Moon,
        onSelect: onToggleTheme,
      },
      ...(missingCount > 0
        ? [
            {
              id: 'act-missing',
              section: 'Quick Actions' as const,
              label: `Review items missing reflection (${missingCount})`,
              subtitle: 'Filter active canvas to quick-saved items',
              keywords: 'reflection note missing unsorted',
              icon: Sparkles,
              onSelect: onFilterMissingReflection,
            },
          ]
        : []),
      {
        id: 'nav-images',
        section: 'Quick Actions',
        label: 'Go to Images archive',
        keywords: 'photos stills gallery',
        icon: ImageIcon,
        onSelect: () => onSelectSection('image'),
      },
      {
        id: 'nav-videos',
        section: 'Quick Actions',
        label: 'Go to Video archive',
        keywords: 'clips reels movies films',
        icon: Film,
        onSelect: () => onSelectSection('video'),
      },
      {
        id: 'nav-audio',
        section: 'Quick Actions',
        label: 'Go to Audio & Voice Studio',
        keywords: 'sound ambient voice notes',
        icon: Volume2,
        onSelect: () => onSelectSection('audio'),
      },
      {
        id: 'nav-categories',
        section: 'Quick Actions',
        label: 'Manage Categories',
        keywords: 'moods tags groups folders',
        icon: FolderOpen,
        onSelect: () => onSelectSection('categories'),
      },
      {
        id: 'nav-feed',
        section: 'Quick Actions',
        label: 'Open Video Feed',
        subtitle: 'Vertical local folder reel feed with likes & feeling notes',
        keywords: 'tiktok reel social video feed local folder feelings comments',
        icon: Clapperboard,
        onSelect: () => onSelectSection('feed'),
      },
      {
        id: 'nav-ontology',
        section: 'Quick Actions',
        label: 'Open Auto Ontology',
        subtitle: 'Explore semantic graph, glossary & grounded Q&A',
        keywords: 'ontology graph glossary semantic terms compile knowledge',
        icon: Network,
        onSelect: () => onSelectSection('ontology'),
      },
      ...(onSelectThemePreset
        ? THEME_PRESETS.map((preset) => ({
            id: `theme-${preset.id}`,
            section: 'Quick Actions' as const,
            label: `Theme: ${preset.name}`,
            subtitle: activeThemeId === preset.id ? 'Currently active' : preset.isDark ? 'Dark surface' : 'Light surface',
            keywords: `theme color palette surface ${preset.name} ${preset.isDark ? 'dark' : 'light'}`,
            icon: Palette,
            accentHex: preset.bgHex,
            onSelect: () => onSelectThemePreset(preset.id),
          }))
        : []),
    ];

    const boardEntries: CommandEntry[] = boards.map((board) => ({
      id: `board-${board.id}`,
      section: 'Mood Boards',
      label: board.title,
      subtitle: `${Object.keys(board.layouts).length} items${
        board.id === activeBoardId ? ' · active' : ''
      }`,
      keywords: 'switch board canvas',
      icon: LayoutGrid,
      onSelect: () => onSelectBoard(board.id),
    }));

    const itemEntries: CommandEntry[] = items.map((item) => {
      const cat = categories.find((c) => c.id === item.categoryId);
      const Icon =
        item.mediaType === 'video' ? Film : item.mediaType === 'audio' ? Volume2 : ImageIcon;
      return {
        id: `item-${item.id}`,
        section: 'Saved Items',
        label: item.title,
        subtitle: [cat?.name, item.feeling].filter(Boolean).join(' · '),
        keywords: `${item.whySaved} ${item.sourceLabel} ${item.mediaType}`,
        icon: Icon,
        accentHex: cat?.accentHex,
        onSelect: () => onFocusItem(item.id),
      };
    });

    return [...actions, ...boardEntries, ...itemEntries];
  }, [
    activeBoardId,
    activeThemeId,
    boards,
    categories,
    isDark,
    items,
    missingCount,
    onCreateBoard,
    onExportPng,
    onFilterMissingReflection,
    onFocusItem,
    onOpenArchivePicker,
    onOpenPresentation,
    onOpenSave,
    onSelectBoard,
    onSelectSection,
    onSelectThemePreset,
    onToggleTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Keep default list compact and scannable
      const actions = allEntries.filter((e) => e.section === 'Quick Actions').slice(0, 7);
      const boardList = allEntries.filter((e) => e.section === 'Mood Boards');
      const recentItems = allEntries.filter((e) => e.section === 'Saved Items').slice(0, 6);
      return [...actions, ...boardList, ...recentItems];
    }
    return allEntries.filter((entry) => {
      const hay = `${entry.label} ${entry.subtitle || ''} ${entry.keywords || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allEntries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        const chosen = filtered[activeIndex];
        onClose();
        chosen.onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filtered, onClose, open]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-cmd-index="${activeIndex}"]`);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (!open) return null;

  const groupedSections: Array<{
    title: CommandEntry['section'];
    entries: Array<{ entry: CommandEntry; index: number }>;
  }> = [];
  let runningIdx = 0;
  for (const title of ['Quick Actions', 'Mood Boards', 'Saved Items'] as const) {
    const matches = filtered.filter((e) => e.section === title);
    if (matches.length > 0) {
      groupedSections.push({
        title,
        entries: matches.map((entry) => ({ entry, index: runningIdx++ })),
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-testid="command-palette"
        onClick={(e) => e.stopPropagation()}
        className="sh-animate-pop w-full max-w-xl rounded-3xl bg-[var(--sh-glass)] backdrop-blur-2xl border border-[var(--sh-border)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--sh-border)]">
          <Search className="w-4 h-4 text-[var(--sh-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a mood, theme, board, item, or action..."
            aria-label="Search commands and items"
            className="flex-1 bg-transparent text-sm text-[var(--sh-text)] placeholder:text-[var(--sh-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 rounded-md text-[var(--sh-muted)] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[10px] font-mono text-[var(--sh-muted)]">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2 space-y-2">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--sh-muted)]">
              No matching commands, boards, or items.
            </p>
          ) : (
            groupedSections.map((group) => (
              <div key={group.title}>
                <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--sh-muted)]">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.entries.map(({ entry, index }) => {
                    const Icon = entry.icon;
                    const isSelected = index === activeIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        data-cmd-index={index}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => {
                          onClose();
                          entry.onSelect();
                        }}
                        style={
                          isSelected
                            ? { backgroundColor: 'var(--sh-accent-soft)' }
                            : undefined
                        }
                        className={`sh-press w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-colors ${
                          isSelected
                            ? 'text-[var(--sh-text)]'
                            : 'text-[var(--sh-muted)] hover:text-[var(--sh-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[var(--sh-accent)] text-[var(--sh-accent-fg)]'
                              : 'bg-black/[0.05] dark:bg-white/[0.07] text-[var(--sh-muted)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-medium text-[var(--sh-text)] truncate">
                            {entry.label}
                          </span>
                          {entry.subtitle && (
                            <span className="block text-[11px] text-[var(--sh-muted)] truncate">
                              {entry.subtitle}
                            </span>
                          )}
                        </span>
                        {entry.accentHex && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/20 shrink-0"
                            style={{ backgroundColor: entry.accentHex }}
                          />
                        )}
                        {isSelected && (
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--sh-accent)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--sh-border)] flex items-center justify-between text-[10px] text-[var(--sh-muted)] font-mono">
          <span>↑↓ navigate · Enter open</span>
          <span>Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
