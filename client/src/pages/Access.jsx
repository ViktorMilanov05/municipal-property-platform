import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { signIn } from '../api/client';
import { ErrorNotice } from '../components/CatalogFeedback';
import Brand from '../components/Brand';
import City from '../components/City';

function FieldIcon({ type }) {
  return <svg className="field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {type === 'email' ? <><rect x="2" y="4.5" width="20" height="15" rx="3"/><path d="M3 6l9 7 9-7"/></>
      : type === 'name' ? <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></>
      : <><rect x="4" y="10" width="16" height="11" rx="2.5"/><path className="shackle" d="M7 10V7a5 5 0 0 1 10 0v3"/><path d="M12 15v2"/></>}
  </svg>;
}

function Password({ register }) {
  const [shown, show] = useState(false);
  return <div className="password">
    <label htmlFor="password">Password</label>
    <div className="field"><FieldIcon type="password"/><input id="password" name="password" type={shown ? 'text' : 'password'}
      autoComplete={register ? 'new-password' : 'current-password'} required
      minLength={register ? 15 : 1} maxLength={72} aria-describedby={register ? 'rules' : undefined}/>
      <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => show(!shown)}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.3"/>
          {shown && <path d="M3 3L21 21"/>}
        </svg>
      </button></div>
    {register && <small id="rules">Use at least 15 characters, up to 72 bytes. Try a phrase with unrelated words.</small>}
  </div>;
}

export default function Access({ mode }) {
  return <div className="gateway">
    <header className="masthead">
      <Brand/>
      <Link className="browse" to="/catalog">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" aria-hidden="true">
          <path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17"/>
        </svg>
        Public catalog
      </Link>
    </header>
    <main className="access">
      <City/>
      <Entry key={mode} mode={mode}/>
    </main>
  </div>;
}

function Entry({ mode }) {
  const register = mode === 'register';
  const verify = mode === 'verify';
  const { hash } = useLocation();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = sent ? 'Check your email' : verify ? 'Confirm your email' : register ? 'Create account' : 'Sign in';
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (verify) data.token = hash.slice(1);
    setError('');
    setBusy(true);
    try {
      await signIn(mode, data);
      setSent(register);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="entry" key={sent ? 'sent' : 'form'}>
    <h1>{mode === 'login' ? <>Welcome back<svg className="rays" viewBox="0 0 40 38" aria-hidden="true">
      <path d="M5 19Q8 8 7 3M15 23Q23 10 30 7M21 32Q28 29 36 30" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
    </svg></> : title}</h1>
    {mode === 'login' && <p>Sign in to your municipal property account.</p>}
    {sent ? <p>If this address is new, we’ve sent a confirmation link. It expires in 30 minutes. Use the latest link, or register again if it expires.</p>
      : <>
        {verify && <p>Enter the password you chose at registration.</p>}
        {register && <p>We’ll email you a link to confirm your citizen account.</p>}
        <form onSubmit={submit} aria-busy={busy}>
          {register && <label>Full name<span className="field"><FieldIcon type="name"/><input name="name" autoComplete="name" minLength={2} maxLength={100} required/></span></label>}
          {!verify && <label>Email address<span className="field"><FieldIcon type="email"/><input name="email" type="email" maxLength={254} autoComplete="username" required/></span></label>}
          <Password register={register}/>
          <ErrorNotice error={error}/>
          <button className="primary" disabled={busy}>{busy ? (register ? 'Sending link…' : 'Signing in…') : title}
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 10H17M11 4L17 10L11 16"/></svg>
          </button>
        </form>
      </>}
    <div className="alternative">{register || verify ? <>Have an account? <Link to="/login">Sign in</Link></>
      : <>New here? <Link to="/register">Create an account</Link></>}</div>
  </section>;
}
