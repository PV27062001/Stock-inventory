'use client';

import { useEffect, useState } from 'react';

/**
 * The Veedu logo ("Lit window", SPEC §5 "Brand"): a white house on an indigo tile, four windows for
 * the apps, one lit amber. Plain SVG + CSS (globals.css, `vd-` classes), no package.
 * - `intro`: the house builds itself once (tile opens, walls rise, roof drops, windows fly in from
 *   the corners, one window flickers on, a shine sweeps), about 2.5 s.
 * - `loop`: the finished house; the light hops window to window (loading).
 * - `static`: the finished logo.
 * Reduced motion shows the finished logo.
 */
export function VeeduMark({ mode = 'static', size = 150 }: { mode?: 'intro' | 'loop' | 'static'; size?: number }) {
  const win = (cls: string, x: number, y: number, fill: string) => (
    <g className={cls}>
      <rect x={x} y={y} width="11" height="8.5" rx="2.4" fill={fill} />
    </g>
  );
  return (
    <div className={`vd-mark vd-${mode}`} style={{ width: size, height: size }} aria-hidden>
      <div className="vd-tile">
        <div className="vd-warm" />
      </div>
      <svg viewBox="0 0 100 100">
        <defs>
          <radialGradient id="vd-glow">
            <stop offset="0" stopColor="#ffc46b" stopOpacity=".85" />
            <stop offset="1" stopColor="#ffc46b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse className="vd-shadow" cx="50" cy="80" rx="22" ry="2.2" fill="#000" opacity=".22" />
        <g className="vd-house">
          <g className="vd-walls">
            <rect x="31" y="47" width="38" height="31" rx="7" fill="#fff" />
          </g>
          <g className="vd-roof">
            <path d="M24 50 50 28 76 50" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <circle className="vd-glow" cx="57.5" cy="57.2" r="14" fill="url(#vd-glow)" />
          {win('vd-win vd-w1', 37, 53, '#c7cfe8')}
          {win('vd-win vd-w2', 52, 53, '#c7cfe8')}
          {win('vd-win vd-w3', 37, 65, '#c7cfe8')}
          {win('vd-win vd-w4', 52, 65, '#c7cfe8')}
          {mode === 'loop' ? (
            <>
              {win('vd-hop vd-h1', 37, 53, '#ffb648')}
              {win('vd-hop vd-h2', 52, 53, '#ffb648')}
              {win('vd-hop vd-h3', 37, 65, '#ffb648')}
              {win('vd-hop vd-h4', 52, 65, '#ffb648')}
            </>
          ) : (
            <rect className="vd-lit" x="52" y="53" width="11" height="8.5" rx="2.4" fill="#ffb648" />
          )}
        </g>
      </svg>
    </div>
  );
}

/** "Veedu · வீடு · by Sri Amman" under the mark; letters rise one by one in `intro`. */
export function VeeduWordmark({ intro = false }: { intro?: boolean }) {
  return (
    <div className={`vd-word text-center ${intro ? 'vd-word-intro' : ''}`}>
      <p className="flex justify-center text-[2rem] font-extrabold leading-none tracking-tight text-foreground">
        {[...'Veedu'].map((c, i) => (
          <span key={i} style={{ animationDelay: `${2 + i * 0.06}s` }}>
            {c}
          </span>
        ))}
      </p>
      <p className="vd-sub mt-1.5 text-[15px] font-bold text-muted-foreground">வீடு</p>
      <p className="vd-by mt-2.5 text-xs font-semibold text-muted-foreground">by Sri Amman</p>
    </div>
  );
}

const INTRO_KEY = 'veedu-intro-v1';

/**
 * Opening screen (white; dark in dark mode): plays the build-up once per app launch (per tab
 * session), over whatever is loading underneath, then fades away. Tap anywhere to skip.
 */
export function VeeduIntro() {
  const [state, setState] = useState<'off' | 'on' | 'leaving'>('off');

  useEffect(() => {
    try {
      if (sessionStorage.getItem(INTRO_KEY)) return;
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setState('on');
    const leave = setTimeout(() => setState('leaving'), reduced ? 700 : 2700);
    const done = setTimeout(() => setState('off'), reduced ? 1000 : 3050);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, []);

  if (state === 'off') return null;
  return (
    <div
      role="presentation"
      onClick={() => {
        setState('leaving');
        setTimeout(() => setState('off'), 300);
      }}
      className={`vd-splash fixed inset-0 z-[90] flex flex-col items-center justify-center gap-6 bg-background ${state === 'leaving' ? 'vd-intro-out' : ''}`}
    >
      <VeeduMark mode="intro" size={150} />
      <VeeduWordmark intro />
    </div>
  );
}
