import { useId } from 'react';
import sections from '@/lib/stadium-sections.json';
import { money, zoneAvailability, type ZonePrice } from '@/lib/ticket-data';

const colors: Record<string, string> = {
  general: '#c7a2df', pista: '#c7a2df', platea: '#d8c1e8', palco: '#e0d2e9',
  grada: '#d0b5e1', vista: '#a986c4', cabecera: '#ba9ad2',
};

export function StadiumMap({ selected, prices, onSelect, includeEmpty = false, live = false, livePercents }: {
  selected?: string;
  prices?: ZonePrice[];
  onSelect?: (name: string) => void;
  includeEmpty?: boolean;
  live?: boolean;
  livePercents?: ReadonlyMap<string, number>;
}) {
  const title = useId();
  const pricesByName = new Map(prices?.map(item => [item.zone, item]));
  return (
    <svg viewBox="0 0 420 420" role={onSelect ? 'group' : 'img'} aria-labelledby={title} className="mx-auto block w-full max-w-[540px]">
      <title id={title}>{`Plano del estadio con gradas laterales y escenario al sur${selected ? `. Zona seleccionada: ${selected}` : ''}`}</title>
      <path d="M12 279 28 100Q46 16 110 14H310Q374 16 392 100L408 279 267 403H153Z" fill="#eee8f1" stroke="#d4c6dc" strokeWidth="2" />
      {sections.map(section => {
        const price = pricesByName.get(section.name);
        const interactive = Boolean(onSelect && (price || includeEmpty));
        const active = selected === section.name;
        const soldOut = price?.available === 0;
        const estimated = livePercents?.get(section.name);
        const partiallyAvailable = !!price?.capacity && !!price.available && (estimated !== undefined ? estimated < 100 : price.available < price.capacity);
        const neutral = prices !== undefined && !price;
        const fill = active ? '#75439a' : soldOut ? '#d7cedd' : neutral ? '#e6ddea' : partiallyAvailable ? '#ad85c9' : colors[section.group];
        const status = price ? estimated === undefined ? zoneAvailability(price) : `${estimated}% estimado` : '';
        const label = price ? `${section.name}, ${money(price.amount)} MXN${live ? `, ${status}` : ''}` : section.name;
        const percent = live && price?.capacity ? `${estimated ?? Math.round(100 * (price.available ?? 0) / price.capacity)}%` : '';
        const central = section.name === 'General B';
        return <g key={section.id} data-zone={section.name}
          role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? label : undefined} aria-pressed={interactive ? active : undefined}
          className={interactive ? 'stadium-zone' : undefined}
          onClick={interactive ? () => onSelect?.(section.name) : undefined}
          onKeyDown={interactive ? event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            onSelect?.(section.name);
          } : undefined}>
          <title>{label}</title>
          <path d={section.path} fill={fill} stroke="#fff" strokeWidth="1.2" />
          <text x={section.x} y={section.y - (percent ? central ? 13 : 4 : 0)} textAnchor="middle" dominantBaseline="central" fontWeight="700"
            fontSize={section.label === 'GENERAL B' ? '14' : '7.2'} fill={active ? 'white' : '#321b46'} pointerEvents="none">
            {section.label}
          </text>
          {percent && <text className="zone-percentage" key={percent} x={section.x} y={section.y + (central ? 10 : 4)}
            textAnchor="middle" dominantBaseline="central" fontSize={central ? '21' : '6.7'} fontWeight="800"
            fill={active ? 'white' : '#321b46'} pointerEvents="none">{percent}</text>}
        </g>;
      })}
      <path d="M122 352H298V365H260V390H160V365H122Z" fill="#533073" />
      <text x="210" y="378" textAnchor="middle" fontSize="11" fontWeight="700" fill="white">ESCENARIO</text>
    </svg>
  );
}
