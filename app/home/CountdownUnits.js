'use client';

// The launch countdown's digit block, shared by the launch detail view and the
// desktop NEXT LAUNCH highlight so both always look identical.
export default function CountdownUnits({ timeLeft }) {
  return (
    <div className="st-lm-cd-units" style={{ display: 'flex', justifyContent: 'center', alignItems: 'stretch', flexWrap: 'wrap', maxWidth: '640px', margin: '0 auto' }}>
      {[
        { label: 'DAYS', val: timeLeft.days },
        { label: 'HOURS', val: timeLeft.hours },
        { label: 'MIN', val: timeLeft.minutes },
        { label: 'SEC', val: timeLeft.seconds }
      ].map((t, idx, arr) => (
        <div
          key={idx}
          className="st-lm-cd-unit"
          style={{
            flex: '1 1 90px',
            padding: '0 1rem',
            borderRight: idx < arr.length - 1 ? '1px solid rgba(255,255,255,0.12)' : 'none'
          }}
        >
          <div className="st-lm-cd-val" style={{ fontSize: 'clamp(2rem, 6vw, 3.25rem)', fontWeight: '700', color: '#ffffff', fontFamily: 'var(--font-orbitron), monospace', lineHeight: 1, letterSpacing: '1px' }}>
            {String(t.val).padStart(2, '0')}
          </div>
          <div className="st-lm-cd-lbl" style={{ fontSize: '0.62rem', color: '#71717a', marginTop: '0.7rem', letterSpacing: '3px', fontWeight: '700' }}>
            {t.label}
          </div>
        </div>
      ))}
    </div>
  );
}
