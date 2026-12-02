import { useId } from 'react';

const stands = Array.from({ length: 8 }, (_, row) => {
  const y = 62 + row * 23;
  const inset = row < 3 ? (3 - row) * 7 : 0;
  return `M${21 + inset} ${y} L${78 + inset / 2} ${y} L${76 + inset / 2} ${y + 20} L${18 + inset} ${y + 20} Z`;
});

function color(zone: string, selected?: string) {
  if (!selected) return 'fill-[#b68ccc]';
  if (zone === selected) return 'fill-[#75439a]';
  return 'fill-[#ddd1e5]';
}

export function StadiumMap({ selected }: { selected?: string }) {
  const title = useId();
  return (
    <svg viewBox="0 0 360 350" role="img" aria-labelledby={title} className="mx-auto block w-full max-w-[400px]">
      <title id={title}>{`Plano del estadio con gradas laterales, zonas generales y escenario al sur${selected ? `. Zona seleccionada: ${selected}` : ''}`}</title>
      <path d="M12 247 25 77Q38 13 100 10H260Q322 13 335 77L348 247 237 339H123Z" fill="#eee8f1" stroke="#d4c6dc" strokeWidth="2" />
      {[false, true].map(mirror => (
        <g key={String(mirror)} transform={mirror ? 'translate(360 0) scale(-1 1)' : undefined} stroke="white" strokeWidth="1.5">
          {stands.map((d, i) => <path key={d} d={d} className={color(i < 3 ? 'Grada preferente' : 'Grada general', selected)} />)}
        </g>
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={82 + i * 25} y="27" width="22" height="40" rx="2" className={color('Grada preferente', selected)} />
      ))}
      <path d="M99 78H261L279 201H81Z" className={color('General B', selected)} stroke="white" strokeWidth="2" />
      {[0, 1, 2].map(row => (
        <g key={row}>
          {Array.from({ length: 8 - row * 2 }, (_, i) => (
            <rect key={i} x={86 + row * 23.5 + i * 23.5} y={207 + row * 25} width="21" height="22" rx="2" className={color('General A', selected)} />
          ))}
        </g>
      ))}
      <path d="M118 292H242V305H220V329H140V305H118Z" fill="#533073" />
      <g textAnchor="middle" fontSize="11" fontWeight="700">
        <text x="180" y="143" fill={selected === 'General B' ? 'white' : '#321b46'}>GENERAL B</text>
        <text x="180" y="284" fill="#533073">GENERAL A</text>
        <text x="180" y="313" fill="white">ESCENARIO</text>
      </g>
    </svg>
  );
}
