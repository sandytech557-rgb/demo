import { ChevronLeft, ChevronRight } from 'lucide-react';
import { resetScrollToTop, resetSectionScrollTop } from './ScrollManager';

function buildPageRange(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages = [1];
  const leftSibling = Math.max(2, currentPage - 1);
  const rightSibling = Math.min(totalPages - 1, currentPage + 1);

  if (leftSibling > 3) {
    pages.push('ellipsis-left');
  } else {
    for (let p = 2; p < leftSibling; p += 1) {
      pages.push(p);
    }
  }

  for (let p = leftSibling; p <= rightSibling; p += 1) {
    pages.push(p);
  }

  if (rightSibling < totalPages - 2) {
    pages.push('ellipsis-right');
  } else {
    for (let p = rightSibling + 1; p < totalPages; p += 1) {
      pages.push(p);
    }
  }

  pages.push(totalPages);
  return pages;
}

export default function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  scrollToTop = true,
  scrollTargetId = '',
  className = '',
}) {
  if (!totalPages || totalPages <= 1) return null;

  const safeCurrent = Math.max(1, Math.min(Number(currentPage) || 1, totalPages));
  const items = buildPageRange(safeCurrent, totalPages);

  const performScrollReset = () => {
    if (scrollTargetId) {
      resetSectionScrollTop(scrollTargetId);
    } else {
      resetScrollToTop();
    }
  };

  const handleSelect = (nextPage, event) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === safeCurrent) return;
    if (event?.currentTarget && typeof event.currentTarget.blur === 'function') {
      event.currentTarget.blur();
    }
    onPageChange(nextPage);
    if (scrollToTop) {
      performScrollReset();
      requestAnimationFrame(() => {
        performScrollReset();
      });
      setTimeout(() => {
        performScrollReset();
      }, 60);
    }
  };

  const showRange =
    typeof totalItems === 'number' && typeof pageSize === 'number' && totalItems > 0 && pageSize > 0;
  const startItem = showRange ? (safeCurrent - 1) * pageSize + 1 : 0;
  const endItem = showRange ? Math.min(safeCurrent * pageSize, totalItems) : 0;

  return (
    <div
      className={`mt-8 flex flex-col items-center justify-between gap-3 border-t border-[var(--border-color)] pt-5 sm:flex-row ${className}`}
    >
      <div className="text-xs font-medium text-[var(--text-secondary)]">
        {showRange ? (
          <>
            Showing <strong className="text-[var(--text-primary)]">{startItem}</strong>–
            <strong className="text-[var(--text-primary)]">{endItem}</strong> of{' '}
            <strong className="text-[var(--text-primary)]">{totalItems}</strong>
          </>
        ) : (
          <>
            Page <strong className="text-[var(--text-primary)]">{safeCurrent}</strong> of{' '}
            <strong className="text-[var(--text-primary)]">{totalPages}</strong>
          </>
        )}
      </div>

      <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={(e) => handleSelect(safeCurrent - 1, e)}
          disabled={safeCurrent <= 1}
          aria-label="Previous page"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        {items.map((item) => {
          if (typeof item !== 'number') {
            return (
              <span
                key={item}
                aria-hidden="true"
                className="inline-flex h-9 min-w-[2rem] items-center justify-center px-1 text-xs font-semibold text-[var(--text-secondary)]"
              >
                …
              </span>
            );
          }

          const isActive = item === safeCurrent;
          return (
            <button
              key={item}
              type="button"
              onClick={(e) => handleSelect(item, e)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={`Page ${item}`}
              className={`inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-lg border px-2.5 text-xs font-bold ${
                isActive
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {item}
            </button>
          );
        })}

        <button
          type="button"
          onClick={(e) => handleSelect(safeCurrent + 1, e)}
          disabled={safeCurrent >= totalPages}
          aria-label="Next page"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </nav>
    </div>
  );
}
