import { forwardRef, useEffect, useRef, useState, type ReactNode, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from 'react';
import { isPlaceholder } from '../../content/placeholder';

/** Renders copy; placeholders get a `.ph` span (dashed amber outline in dev only). */
export function Copy({ text, as: Tag = 'span', className }: { text: string; as?: 'span' | 'p' | 'strong' | 'em'; className?: string }) {
  if (isPlaceholder(text)) {
    return (
      <Tag className={className}>
        <span className="ph">{text}</span>
      </Tag>
    );
  }
  return <Tag className={className}>{text}</Tag>;
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%/<>_';

/** Decodes text through random glyphs. ≤ 300 ms. */
export function scramble(el: HTMLElement, finalText: string, duration = 280) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = finalText;
    return;
  }
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const reveal = Math.floor(t * finalText.length);
    let out = '';
    for (let i = 0; i < finalText.length; i++) {
      const ch = finalText[i];
      out += i < reveal || ch === ' ' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (t < 1) requestAnimationFrame(tick);
    else el.textContent = finalText;
  };
  requestAnimationFrame(tick);
}

type CommonProps = { label: string; variant?: 'solid' | 'ghost'; icon?: ReactNode; cursor?: string };

function useScrambleHover(label: string) {
  const textRef = useRef<HTMLSpanElement>(null);
  const onEnter = () => textRef.current && scramble(textRef.current, label);
  return { textRef, onEnter };
}

/** HUD bracket button: ⌜ LABEL ⌟ — brackets expand + text decodes on hover. */
export const HudButton = forwardRef<HTMLButtonElement, CommonProps & ButtonHTMLAttributes<HTMLButtonElement>>(
  function HudButton({ label, variant = 'ghost', icon, className = '', cursor, ...rest }, ref) {
    const { textRef, onEnter } = useScrambleHover(label);
    return (
      <button
        ref={ref}
        type="button"
        className={`hud-btn hud-btn--${variant} ${className}`}
        data-magnetic
        data-cursor={cursor}
        onMouseEnter={onEnter}
        onFocus={onEnter}
        {...rest}
      >
        <span className="hud-btn__br hud-btn__br--l" aria-hidden="true" />
        <span ref={textRef} className="hud-btn__text">{label}</span>
        {icon}
        <span className="hud-btn__br hud-btn__br--r" aria-hidden="true" />
      </button>
    );
  },
);

export function HudLink({ label, variant = 'ghost', icon, className = '', cursor, ...rest }: CommonProps & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { textRef, onEnter } = useScrambleHover(label);
  return (
    <a className={`hud-btn hud-btn--${variant} ${className}`} data-magnetic data-cursor={cursor} onMouseEnter={onEnter} onFocus={onEnter} {...rest}>
      <span className="hud-btn__br hud-btn__br--l" aria-hidden="true" />
      <span ref={textRef} className="hud-btn__text">{label}</span>
      {icon}
      <span className="hud-btn__br hud-btn__br--r" aria-hidden="true" />
    </a>
  );
}

/** Live clock in a fixed time zone (IST by default). */
export function Clock({ timeZone = 'Asia/Kolkata', seconds = true, suffix = 'IST' }: { timeZone?: string; seconds?: boolean; suffix?: string }) {
  const fmt = useRef(
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined, hour12: false }),
  );
  const [now, setNow] = useState(() => fmt.current.format(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setNow(fmt.current.format(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <time className="mono" aria-label={`Local time in Kolkata ${now}`}>
      {now} {suffix}
    </time>
  );
}

/** Splits text into per-character spans (aria-hidden) with an sr-only copy. */
export function SplitChars({ text, className = '' }: { text: string; className?: string }) {
  const chars = Array.from(text);
  const mid = (chars.length - 1) / 2;
  return (
    <span className={`split ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="split__chars">
        {chars.map((c, i) => (
          <span key={i} className="char" data-off={(i - mid) / Math.max(1, mid)}>
            {c === ' ' ? ' ' : c}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Thin HUD frame with corner brackets. */
export function HudFrame({ children, className = '', label, as: Tag = 'div' }: { children: ReactNode; className?: string; label?: string; as?: 'div' | 'article' | 'aside' }) {
  return (
    <Tag className={`hud-frame ${className}`}>
      <span className="hud-frame__c hud-frame__c--tl" aria-hidden="true" />
      <span className="hud-frame__c hud-frame__c--tr" aria-hidden="true" />
      <span className="hud-frame__c hud-frame__c--bl" aria-hidden="true" />
      <span className="hud-frame__c hud-frame__c--br" aria-hidden="true" />
      {label && (
        <span className="hud-frame__label mono" aria-hidden="true" data-decode={label}>
          {label}
        </span>
      )}
      <span className="hud-frame__scan" aria-hidden="true" />
      {children}
    </Tag>
  );
}

export function Icon({ name }: { name: 'up' | 'copy' | 'external' | 'sound-on' | 'sound-off' | 'close' | 'download' | 'in' }) {
  const paths: Record<string, ReactNode> = {
    up: <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />,
    copy: (
      <>
        <rect x="5.5" y="5.5" width="8" height="8" />
        <path d="M10.5 3.5v-1h-8v8h1" />
      </>
    ),
    external: <path d="M6 3H3v10h10v-3M9 3h4v4M13 3 7 9" />,
    'sound-on': <path d="M2 6h3l4-3v10l-4-3H2zM11 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6 6 0 0 1 0 9" />,
    'sound-off': <path d="M2 6h3l4-3v10l-4-3H2zM11 6l4 4M15 6l-4 4" />,
    close: <path d="M3 3l10 10M13 3 3 13" />,
    download: <path d="M8 2v9M4 7l4 4 4-4M3 14h10" />,
    in: <path d="M3 6v7M3 3.5v.01M6 13V6m0 3a3 3 0 0 1 6 0v4" />,
  };
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
