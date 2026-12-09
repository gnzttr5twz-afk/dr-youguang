export function IlluGlasses() {
  return (
    <svg className="illu" viewBox="0 0 200 120" aria-hidden="true">
      <circle cx="100" cy="58" r="28" fill="#f4efe4" stroke="#1a2332" strokeWidth="2" />
      <path d="M78 62c8 10 36 10 44 0" fill="none" stroke="#1a2332" strokeWidth="2" strokeLinecap="round" />
      <circle cx="90" cy="54" r="2" fill="#1a2332" />
      <circle cx="110" cy="54" r="2" fill="#1a2332" />
      <g className="illu-lift">
        <rect x="62" y="48" width="30" height="18" rx="8" fill="none" stroke="#0c6b66" strokeWidth="3" />
        <rect x="108" y="48" width="30" height="18" rx="8" fill="none" stroke="#0c6b66" strokeWidth="3" />
        <path d="M92 57h16" stroke="#0c6b66" strokeWidth="3" />
      </g>
    </svg>
  );
}

export function IlluCard() {
  return (
    <svg className="illu" viewBox="0 0 200 120" aria-hidden="true">
      <rect x="78" y="8" width="44" height="104" rx="8" fill="#fff" stroke="#1a2332" strokeWidth="2" />
      <rect x="86" y="18" width="28" height="4" rx="2" fill="#e3dcd0" />
      <g className="illu-card">
        <rect x="36" y="46" width="128" height="40" rx="6" fill="#e7f3f1" stroke="#0c6b66" strokeWidth="2.5" />
        <rect x="48" y="56" width="22" height="16" rx="3" fill="#0c6b66" opacity="0.35" />
      </g>
    </svg>
  );
}

export function IlluTape() {
  return (
    <svg className="illu" viewBox="0 0 200 120" aria-hidden="true">
      <circle cx="46" cy="60" r="22" fill="#f4efe4" stroke="#1a2332" strokeWidth="2" />
      <circle cx="40" cy="56" r="2" fill="#1a2332" />
      <circle cx="54" cy="56" r="2" fill="#1a2332" />
      <path d="M40 68c6 6 14 6 20 0" fill="none" stroke="#1a2332" strokeWidth="2" />
      <rect className="illu-phone" x="132" y="28" width="36" height="64" rx="6" fill="#fff" stroke="#0c6b66" strokeWidth="2.5" />
      <path d="M70 60h58" stroke="#8a5a12" strokeWidth="3" strokeDasharray="4 4" />
      <text x="86" y="52" textAnchor="middle" fontSize="12" fill="#8a5a12" fontWeight="700">
        40
      </text>
    </svg>
  );
}

export function IlluCover({ eye }: { eye: '右' | '左' }) {
  return (
    <svg className="illu" viewBox="0 0 200 120" aria-hidden="true">
      <circle cx="100" cy="60" r="32" fill="#f4efe4" stroke="#1a2332" strokeWidth="2" />
      <circle cx="86" cy="56" r="3" fill="#1a2332" />
      <path d="M108 50c6 4 8 12 4 16" fill="none" stroke="#1a2332" strokeWidth="2.4" strokeLinecap="round" />
      <path className="illu-lid" d="M100 48c10 0 18 8 18 8" fill="none" stroke="#0c6b66" strokeWidth="3" strokeLinecap="round" />
      <text x="100" y="108" textAnchor="middle" fontSize="14" fill="#0c6b66" fontWeight="700">
        閉上{eye === '右' ? '左' : '右'}眼
      </text>
    </svg>
  );
}

export function IlluMove() {
  return (
    <svg className="illu illu-short" viewBox="0 0 200 72" aria-hidden="true">
      <circle cx="36" cy="36" r="16" fill="#f4efe4" stroke="#1a2332" strokeWidth="2" />
      <rect className="illu-approach" x="120" y="16" width="28" height="40" rx="5" fill="#fff" stroke="#0c6b66" strokeWidth="2.5" />
      <path d="M58 36h48" stroke="#0c6b66" strokeWidth="2" markerEnd="url(#arr)" />
      <defs>
        <marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0 0l6 3-6 3z" fill="#0c6b66" />
        </marker>
      </defs>
    </svg>
  );
}
