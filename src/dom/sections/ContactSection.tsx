import { Fragment, useRef, useState, type FormEvent } from 'react';
import { Chapter } from './Chapter';
import { contact } from '../../content/contact';
import { profile } from '../../content/profile';
import { Clock, Copy, HudButton, HudLink, Icon } from '../ui/primitives';
import { useScrub, windowed } from '../../hooks/useScrub';
import { isPlaceholder, isRealUrl } from '../../content/placeholder';
import { useExperience } from '../../store/useExperience';
import { scrollToChapter } from '../../core/scroll';
import { RETURN_ORBIT_AT } from '../../config/timeline';


export function ContactSection() {
  const ref = useRef<HTMLElement>(null);
  useScrub(ref, (tl) => {
    windowed(tl, '.contact__head', RETURN_ORBIT_AT, 1, { fade: 0.08, y: 40, keepEnd: true });
    windowed(tl, '.contact__body', RETURN_ORBIT_AT + 0.08, 1, { fade: 0.08, y: 30, keepEnd: true });
    windowed(tl, '.footer-hud', RETURN_ORBIT_AT + 0.12, 1, { fade: 0.06, y: 12, keepEnd: true });
    windowed(tl, '.return__caption', 0.02, RETURN_ORBIT_AT - 0.04, { fade: 0.04, y: 10 });
  });

  return (
    <Chapter id="transmit" ref={ref} className="chapter--last">
      <p className="return__caption mono" aria-hidden="true">
        Pulling back · realm → screen → room → city → clouds → orbit
      </p>
      <div className="contact">
        <header className="contact__head">
          <p className="mono label" data-decode="">Contact</p>
          <h2 id="h-transmit" className="contact__title display" aria-label={contact.headline}>
            {contact.headline.split(' ').map((w, i) => (
              <Fragment key={i}>
                <span className="mask" aria-hidden="true">
                  <span className="mask__in" style={{ animationDelay: `${i * 70}ms` }}>
                    {w}
                  </span>
                </span>{' '}
              </Fragment>
            ))}
          </h2>
          <Copy as="p" className="contact__sub" text={contact.subHeadline} />
        </header>
        <div className="contact__body">
          <ContactActions />
          <ContactForm />
        </div>
      </div>
      <Footer />
    </Chapter>
  );
}

function ContactActions() {
  const showToast = useExperience((s) => s.showToast);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contact.email);
      showToast('Email copied');
    } catch {
      showToast('Copy failed — select the address instead');
    }
  };
  return (
    <div className="contact__actions">
      <div className="contact__email">
        <a className="contact__email-link" href={`mailto:${contact.email}`} data-magnetic>
          {contact.email}
        </a>
        <HudButton label="Copy email" onClick={copy} icon={<Icon name="copy" />} />
      </div>
      <div className="contact__links">
        {isRealUrl(contact.linkedin) ? (
          <HudLink label="LinkedIn" href={contact.linkedin} target="_blank" rel="noopener noreferrer me" icon={<Icon name="in" />} />
        ) : (
          <span className="ph mono">{contact.linkedin}</span>
        )}
        {isRealUrl(contact.resumeUrl) ? (
          <HudLink label="Download résumé" href={contact.resumeUrl} download icon={<Icon name="download" />} />
        ) : (
          <span className="ph mono">{contact.resumeUrl}</span>
        )}
      </div>
    </div>
  );
}

type FormState = 'idle' | 'sending' | 'sent' | 'error';
type Errors = Partial<Record<'name' | 'email' | 'message', string>>;

function validate(data: FormData): Errors {
  const e: Errors = {};
  const name = String(data.get('name') || '').trim();
  const email = String(data.get('email') || '').trim();
  const message = String(data.get('message') || '').trim();
  if (name.length < 2) e.name = 'Enter your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = 'Enter a valid email address, like name@example.com.';
  if (message.length < 10) e.message = 'Write at least 10 characters so I know what this is about.';
  return e;
}

function ContactForm() {
  const [state, setState] = useState<FormState>('idle');
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState('');
  const configured = isRealUrl(contact.formEndpoint) && !isPlaceholder(contact.formEndpoint);

  const onSubmit = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const data = new FormData(form);
    if (String(data.get('company') || '')) return; // honeypot
    const errs = validate(data);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = form.querySelector<HTMLElement>(`[name="${Object.keys(errs)[0]}"]`);
      first?.focus();
      return;
    }
    if (!configured) {
      setState('error');
      setError(`The form isn't connected yet. Email ${contact.email} directly.`);
      return;
    }
    setState('sending');
    setError('');
    try {
      const res = await fetch(contact.formEndpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(String(res.status));
      setState('sent');
      form.reset();
    } catch {
      setState('error');
      setError(`Message not sent — the server didn't respond. Try again or email ${contact.email}.`);
    }
  };

  return (
    <form className="contact-form" noValidate onSubmit={onSubmit} aria-describedby="form-status">
      <div className="field">
        <label htmlFor="cf-name" className="mono">
          Name
        </label>
        <input id="cf-name" name="name" autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'cf-name-err' : undefined} />
        {errors.name && (
          <p id="cf-name-err" className="field__err mono">
            {errors.name}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="cf-email" className="mono">
          Email
        </label>
        <input id="cf-email" name="email" type="email" autoComplete="email" aria-invalid={!!errors.email} aria-describedby={errors.email ? 'cf-email-err' : undefined} />
        {errors.email && (
          <p id="cf-email-err" className="field__err mono">
            {errors.email}
          </p>
        )}
      </div>
      <div className="field field--wide">
        <label htmlFor="cf-message" className="mono">
          Message
        </label>
        <textarea id="cf-message" name="message" rows={4} aria-invalid={!!errors.message} aria-describedby={errors.message ? 'cf-message-err' : undefined} />
        {errors.message && (
          <p id="cf-message-err" className="field__err mono">
            {errors.message}
          </p>
        )}
      </div>
      <input className="hp" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <div className="contact-form__foot">
        <HudButton label={state === 'sending' ? 'Sending…' : 'Send message'} type="submit" variant="solid" disabled={state === 'sending'} />
        <p id="form-status" className={`form-status mono form-status--${state}`} role="status" aria-live="polite">
          {state === 'sent' && 'Message sent. I’ll reply by email.'}
          {state === 'error' && error}
        </p>
      </div>
      {!configured && import.meta.env.DEV && <p className="ph mono">{contact.formEndpoint}</p>}
    </form>
  );
}

function Footer() {
  return (
    <footer className="footer-hud mono">
      <span>
        © {new Date().getFullYear()} {profile.name}
      </span>
      <Clock />
      <span className="signal-strength" aria-label="Signal strength 4 of 5">
        Signal strength <span aria-hidden="true">▮▮▮▮▯</span>
      </span>
      <span className="footer-hud__built">{contact.builtWith}</span>
      <HudButton label="Back to orbit" onClick={() => scrollToChapter('orbit')} icon={<Icon name="up" />} />
    </footer>
  );
}
