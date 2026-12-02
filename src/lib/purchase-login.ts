type PurchasePage = '/fila' | '/checkout' | '/asientos';
type PurchaseSearch = Record<string, string | string[] | undefined>;

const eventIdPattern = /^[a-zA-Z0-9_-]{1,80}$/;
const orderPattern = /^OT-[a-f0-9-]{36}$/i;

export function purchaseContinuation(page: PurchasePage, search: PurchaseSearch) {
  if (page !== '/fila' && typeof search.orden === 'string' && orderPattern.test(search.orden)) {
    return `${page}?orden=${search.orden}`;
  }
  if (typeof search.evento === 'string' && eventIdPattern.test(search.evento)) return `${page}?evento=${search.evento}`;
  return null;
}

export function safePurchaseContinuation(value: string | null) {
  if (!value) return null;
  const [path, query] = value.split('?', 2);
  if ((path !== '/fila' && path !== '/checkout' && path !== '/asientos') || !query) return null;
  const params = Object.fromEntries(new URLSearchParams(query));
  return purchaseContinuation(path, params);
}

export function purchaseLogin(continuation: string | null) {
  return continuation ? `/login?${new URLSearchParams({ continuar: continuation })}` : '/login';
}
