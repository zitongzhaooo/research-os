import type { Role } from '../shared/contracts';

// Drawn in the same coordinate system so portraits stay legible at 24–42 px.
export function Portrait({ id }: { id: Role }) {
  const lead = id === 'coordinator',
    glasses = id === 'engineer';
  const hair = lead ? '#342640' : glasses ? '#202945' : '#633829';
  const skin = lead ? '#ffd2b6' : glasses ? '#ffd1ab' : '#efad80';
  const shade = lead ? '#dc8f76' : glasses ? '#e49b76' : '#d4835f';
  const shirt = lead ? '#8157be' : glasses ? '#2658a6' : '#cf5728';
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden>
      <rect width="64" height="64" fill={lead ? '#e2d9fb' : glasses ? '#c8e6ff' : '#ffe4ba'} />
      {lead ? (
        <path
          fill={hair}
          d="M16 49Q9 43 12 29C8 13 19 6 28 7A10 10 0 1 1 46 13Q54 20 50 35Q54 50 41 52Z"
        />
      ) : (
        <path fill={hair} d="M15 32Q7 12 23 9Q34-1 46 12Q55 15 48 35L39 41H20Z" />
      )}
      <path fill={shirt} d="M4 66Q8 48 25 46H39Q56 48 60 66Z" />
      <path fill={skin} d="M26 37H38V46L42 48Q33 60 22 48L26 46Z" />
      <path fill={shade} d="M26 37H38V44Q34 49 26 45Z" />
      <ellipse cx="16" cy="31" rx="4" ry="5" fill={skin} />
      <ellipse cx="48" cy="31" rx="4" ry="5" fill={skin} />
      <path
        fill={skin}
        d="M16 25Q16 11 31 11Q48 10 48 26L47 32C46 42 38 46 32 46C25 46 18 41 17 34Z"
      />
      <path
        fill={hair}
        d={
          lead
            ? 'M14 29Q7 7 33 7Q51 6 50 29L47 30Q44 26 43 20Q34 22 25 15Q23 22 16 26L16 30Z'
            : glasses
              ? 'M15 29Q8 17 17 13L14 10Q27 2 36 8Q52 8 50 25L47 28L45 20Q32 19 27 15Q25 19 18 22L17 29Z'
              : 'M15 29L12 24Q6 19 12 16Q9 9 17 9Q19 2 27 6Q33 0 39 6Q49 3 48 11Q58 12 53 20Q54 25 47 29L46 20Q41 24 38 17Q30 22 26 17Q22 24 18 20L17 29Z'
        }
      />
      <g stroke={hair} strokeWidth="1.6" strokeLinecap="round">
        <path d="M21 25Q24 23 27 24M37 24Q40 23 43 25" />
        <path d="M28 38Q32 41 36 38" />
        <path d="M32 31L31 34H33" stroke={shade} />
      </g>
      <g fill="#2b2333">
        <ellipse cx="25" cy="30" rx="1.6" ry="2" />
        <ellipse cx="39" cy="30" rx="1.6" ry="2" />
      </g>
      {glasses && (
        <g stroke={hair} strokeWidth="1.8">
          <circle cx="24" cy="30" r="6" />
          <circle cx="40" cy="30" r="6" />
          <path d="M30 29H34M14 28L18 29M46 29L50 28" />
        </g>
      )}
      {lead && (
        <g fill="#ffb298">
          <ellipse cx="22" cy="34" rx="3" ry="1.7" />
          <ellipse cx="42" cy="34" rx="3" ry="1.7" />
        </g>
      )}
      {lead ? (
        <g fill="#fff">
          <circle cx="15" cy="36" r="2" />
          <circle cx="49" cy="36" r="2" />
          <path d="M23 46L32 52L26 57L19 48ZM41 46L32 52L38 57L45 48Z" />
        </g>
      ) : glasses ? (
        <path fill="#e5effb" d="M23 47Q32 55 41 47L37 64H27Z" />
      ) : (
        <path stroke="#ffa861" strokeWidth="4" d="M16 49Q31 64 48 49" />
      )}
    </svg>
  );
}
