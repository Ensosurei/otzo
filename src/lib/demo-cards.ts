export const demoCards = {
  'otzo-1001': { number: '0000000000001001', last4: '1001', expires: '12/35', code: '101', result: 'approve' },
  'otzo-1002': { number: '0000000000001002', last4: '1002', expires: '12/35', code: '102', result: 'decline' },
} as const;

export type DemoCardId = keyof typeof demoCards;

export function isDemoCardId(value: unknown): value is DemoCardId {
  return typeof value === 'string' && Object.hasOwn(demoCards, value);
}

export function identifyDemoCard(number: string, expires: string, code: string) {
  return (Object.keys(demoCards) as DemoCardId[]).find(id => {
    const card = demoCards[id];
    return number.replace(/\s/g, '') === card.number && expires.trim() === card.expires && code.trim() === card.code;
  }) ?? null;
}
