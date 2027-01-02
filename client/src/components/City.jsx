import { useState } from 'react';
import { Link } from 'react-router-dom';
import './city.css';

const districts = [
  { name: 'City Center', x: 45, y: 17 },
  { name: 'Oborishte', x: 84, y: 34 },
  { name: 'Lozenets', x: 23, y: 61 }
];

function moveView(event) {
  if (event.pointerType !== 'mouse') return;
  const panel = event.currentTarget;
  const bounds = panel.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - .5;
  const y = (event.clientY - bounds.top) / bounds.height - .5;
  panel.style.setProperty('--tilt-x', (y * -5) + 'deg');
  panel.style.setProperty('--tilt-y', (x * 7) + 'deg');
}

export default function City() {
  const [night, setNight] = useState(false);
  return <section className="city" aria-label="Explore Sofia by district" data-night={night}
    onPointerMove={moveView} onPointerLeave={e => {
      e.currentTarget.style.removeProperty('--tilt-x');
      e.currentTarget.style.removeProperty('--tilt-y');
    }}>
    <div className="city-tools">
      <div className="explore">
        <svg viewBox="0 0 32 32" width="27" height="27" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="16" cy="16" r="13"/><path d="M22 9l-3.5 9.5L9 23l4-10Z" strokeLinejoin="round"/>
          <path d="M22 9l-3.5 9.5L13 13Z" stroke="none" fill="currentColor"/>
        </svg>
        Explore by district
      </div>
      <button type="button" className="light-switch" aria-label="Night view" title={night ? 'Switch to daylight' : 'Switch to night'} aria-pressed={night} onClick={() => setNight(!night)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.3"/><path d="M12 1v2.5M12 20.5V23M1 12h2.5M20.5 12H23M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>
        </svg>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>
        </svg>
      </button>
    </div>
    <div className="city-stage">
      <div className="districts">
        <svg className="sky" viewBox="0 0 100 48" aria-hidden="true">
          <g className="birds" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 22q6-1 10 5 2-7 10-9"/>
            <path d="M38 31q9-2 15 6 3-10 14-13"/>
            <path d="M72 8q6-1 9 4 3-6 10-7"/>
          </g>
          <g className="stars" fill="#ffe2a0">
            <path d="M12 14q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8M78 1q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6"/>
            <circle cx="34" cy="5" r="2"/><circle cx="94" cy="38" r="2"/>
            <path d="M54 19q0 12 10 12-10 0-10 12 0-12-10-12 10 0 10-12"/>
          </g>
        </svg>
        <div className="district-art" aria-hidden="true"/>
        {districts.map(({ name, x, y }) =>
          <Link className="district" key={name} to={'/catalog?' + new URLSearchParams({ district: name })}
            aria-label={'Browse properties in ' + name} style={{ left: x + '%', top: y + '%' }}>
            <span>{name}
              <svg width="13" height="13" viewBox="0 0 14 14" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 11l8-8M3 3h8v8"/>
              </svg>
            </span>
          </Link>)}
      </div>
    </div>
  </section>;
}
