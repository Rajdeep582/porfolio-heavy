import { useRef } from 'react';
import { useExperience } from '../store/useExperience';
import { Icon } from './ui/primitives';

export function Nav() {
  const menuOpen = useExperience((s) => s.menuOpen);
  const audioOn = useExperience((s) => s.audioOn);
  const setAudioOn = useExperience((s) => s.setAudioOn);
  const btnRef = useRef<HTMLButtonElement>(null);

  const toggleMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      document.documentElement.style.setProperty('--menu-x', `${r.left + r.width / 2}px`);
      document.documentElement.style.setProperty('--menu-y', `${r.top + r.height / 2}px`);
    }
    useExperience.setState({ menuOpen: !menuOpen });
  };

  return (
    <header className="nav" role="banner">
      <span className="nav__spacer" aria-hidden="true" />
      <div className="nav__right">
        <button
          type="button"
          className="nav__icon"
          aria-pressed={audioOn}
          aria-label={audioOn ? 'Turn ambient sound off' : 'Turn ambient sound on'}
          onClick={() => setAudioOn(!audioOn)}
          data-magnetic
        >
          <Icon name={audioOn ? 'sound-on' : 'sound-off'} />
          <span className="nav__eq" aria-hidden="true" data-on={audioOn}>
            <i />
            <i />
            <i />
          </span>
        </button>
        <button
          ref={btnRef}
          type="button"
          className="nav__menu mono"
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={toggleMenu}
          data-magnetic
        >
          <span aria-hidden="true">[</span> {menuOpen ? 'Close' : 'Menu'} <span aria-hidden="true">]</span>
        </button>
      </div>
    </header>
  );
}
