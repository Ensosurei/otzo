const demoCards = {
  'otzo-1001': { number: '0000000000001001', last4: '1001', expires: '12/35', result: 'approve' },
  'otzo-1002': { number: '0000000000001002', last4: '1002', expires: '12/35', result: 'decline' },
} as const;

export function describeDemoCard(value: unknown) {
  if (typeof value !== 'string') return null;
  if (Object.hasOwn(demoCards, value)) {
    const { last4, expires, result } = demoCards[value as keyof typeof demoCards];
    return { last4, expires, result };
  }
  const match = /^otzo-test-(\d{4})-((?:0[1-9]|1[0-2])\d{2})$/.exec(value);
  if (!match) return null;
  const [, last4, date] = match;
  return { last4, expires: `${date.slice(0, 2)}/${date.slice(2)}`, result: 'approve' as const };
}

export function identifyDemoCard(number: string, expires: string, code: string) {
  const digits = number.replace(/[\s-]/g, '');
  const expiry = expires.trim();
  if (!/^\d{13,19}$/.test(digits) || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry) || !/^\d{3,4}$/.test(code.trim())) return null;
  if (digits === demoCards['otzo-1002'].number) return 'otzo-1002';
  if (digits === demoCards['otzo-1001'].number && expiry === demoCards['otzo-1001'].expires) return 'otzo-1001';
  return `otzo-test-${digits.slice(-4)}-${expiry.replace('/', '')}`;
}
