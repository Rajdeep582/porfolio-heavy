import { useEffect, useRef } from 'react';
import { CHAPTERS } from '../config/chapters';
import { useExperience } from '../store/useExperience';
import { lockScroll, scrollToChapter } from '../core/scroll';
import { contact } from '../content/contact';
import { useFocusTrap } from '../hooks/useFocusTrap';

export function Menu() {
  const open = useExperience((s) => s.menuOpen);
  const chapter = useExperience((s) => s.chapter);
  const reduce = useExperience((s) => s.userReducedMotion);
  const systemReduce = useExperience((s) => s.systemReducedMotion);
  const audioOn = useExperience((s) => s.audioOn);
  const setAudioOn = useExperience((s) => s.setAudioOn);
  const setReduce = useExperience((s) => s.setUserReducedMotion);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => useExperience.setState({ menuOpen: false });

  useFocusTrap(ref, open, close);
  useEffect(() => {
    if (ref.current) ref.current.inert = !open;
    if (!open) return;
    lockScroll(true);
    return () => lockScroll(false);
  }, [open]);

  const go = (id: (typeof CHAPTERS)[number]['id']) => {
    close();
    requestAnimationFrame(() => scrollToChapter(id));
  };

  return (
    <div id="site-menu" ref={ref} className={`menu${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Site menu">
      <div className="menu__inner">
        <nav aria-label="Chapters" className="menu__nav">
          <ol>
            {CHAPTERS.map((c, i) => (
              <li key={c.id}>
                <button type="button" className={`menu__link${chapter === c.id ? ' is-current' : ''}`} onClick={() => go(c.id)} data-magnetic>
                  <span className="menu__num mono">{String(i + 1).padStart(2, '0')}</span>
                  <span className="menu__title display">{c.label}</span>
                  <span className="menu__sub mono">{c.heading === c.label ? c.title : c.heading}</span>
                  <span className={`menu__preview preview preview--${c.id}`} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <aside className="menu__side mono">
          <div className="menu__settings" role="group" aria-label="Settings">
            <label className="toggle">
              <input type="checkbox" checked={reduce || systemReduce} disabled={systemReduce} onChange={(e) => setReduce(e.target.checked)} />
              <span className="toggle__ui" aria-hidden="true" />
              <span>Reduce motion{systemReduce ? ' (system setting)' : ''}</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={audioOn} onChange={(e) => setAudioOn(e.target.checked)} />
              <span className="toggle__ui" aria-hidden="true" />
              <span>Ambient sound</span>
            </label>
          </div>
          <a className="menu__email" href={`mailto:${contact.email}`}>
            {contact.email}
          </a>
        </aside>
      </div>
    </div>
  );
}
