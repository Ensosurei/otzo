import 'server-only';

import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth-session';
import { purchaseLogin } from '@/lib/purchase-login';

export async function requirePurchaseSession(continuation: string | null) {
  if (!await getSessionAccount()) redirect(purchaseLogin(continuation));
}
