import type { SectionTab } from '../types/mood';

interface HeaderProps {
  activeSection: SectionTab;
  onSelectSection: (section: SectionTab) => void;
  onOpenSave: () => void;
}

const NAV_ITEMS: Array<{ id: SectionTab; label: string }> = [
  { id: 'board', label: 'Board' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'categories', label: 'Categories' },
];

export function Header({ activeSection, onSelectSection, onOpenSave }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E3DD] dark:border-[#27272A] bg-[#F6F5F2]/95 dark:bg-[#0B0B0C]/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('board');
          }}
          className="font-display text-2xl font-semibold tracking-tight text-[#141413] dark:text-[#F4F4F5] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
        >
          Stillhouse
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav aria-label="Main sections" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded ${
                  isActive
                    ? 'text-[#141413] dark:text-[#F4F4F5]'
                    : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#141413] dark:hover:text-[#F4F4F5]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#2563EB]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenSave}
            className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            Save Item
          </button>
        </div>
      </div>

      {/* Compact mobile section tabs */}
      <nav
        aria-label="Mobile sections"
        className="md:hidden border-t border-[#E5E3DD] dark:border-[#27272A] px-3 py-1.5 flex items-center gap-1 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#141413] text-white dark:bg-[#F4F4F5] dark:text-[#141413]'
                  : 'text-[#57534E] dark:text-[#A1A1AA]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
