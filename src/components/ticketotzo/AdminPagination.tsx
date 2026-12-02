import { ChevronLeft, ChevronRight } from 'lucide-react';

export function AdminPagination({ label, page, pages, onPage, busy = false }: {
  label: string; page: number; pages: number; onPage: (page: number) => void; busy?: boolean;
}) {
  if (pages <= 1) return null;
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, index) => first + index);
  return <nav aria-label={label} className="mt-4 flex flex-wrap items-center gap-2">
    <button type="button" className="icon-button" aria-label="Página anterior" disabled={busy || page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={17} /></button>
    {numbers.map(number => <button key={number} type="button" className={`category-tab ${number === page ? 'active' : ''}`}
      aria-label={`Página ${number}`} aria-current={number === page ? 'page' : undefined}
      disabled={busy || number === page} onClick={() => onPage(number)}>{number}</button>)}
    <button type="button" className="icon-button" aria-label="Página siguiente" disabled={busy || page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={17} /></button>
    <span className="ml-1 text-xs text-slate-500" aria-live="polite">Página {page} de {pages}</span>
  </nav>;
}
