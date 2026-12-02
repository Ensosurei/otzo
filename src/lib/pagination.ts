export const adminPageSize = 5;

export function pageWindow(total: number, requested: number, pageSize = adminPageSize) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(pages, requested)) : 1;
  return { page, pages, total, offset: (page - 1) * pageSize };
}
