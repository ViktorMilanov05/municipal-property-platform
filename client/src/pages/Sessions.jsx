import { useEffect, useState } from 'react';
import { request, signOut } from '../api/client';
import { ErrorNotice, Loading } from '../components/CatalogFeedback';
import ConfirmDialog from '../components/ConfirmDialog';

const date = value => new Date(value).toLocaleString();
export default function Sessions() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request('/auth/sessions', { signal: controller.signal }).then(setItems)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  async function revoke(id) {
    setConfirm(false);
    setError('');
    try {
      if (!id) return await signOut(true);
      await request('/auth/sessions/' + id, { method: 'DELETE' });
      setItems(previous => previous.filter(item => item.id !== id));
    } catch (e) { setError(e.message); }
  }
  return <>
    <header className="page-heading"><h1>Active sessions</h1>
      <button onClick={() => setConfirm(true)}>Sign out everywhere</button>
    </header>
    <ErrorNotice error={error}/>
    {!items && !error && <Loading/>}
    {items && <section className="panel"><ul className="category-list">{items.map(item =>
      <li key={item.id}>
        <div><strong>{item.current ? 'This browser' : 'Other session'}</strong>
          <p>Signed in {date(item.createdAt)} · Last refresh {date(item.updatedAt)}</p>
          <p>Expires {date(item.expiresAt)}</p></div>
        {!item.current && <button className="secondary" onClick={() => revoke(item.id)}>Revoke</button>}
      </li>)}</ul></section>}
    {confirm && <ConfirmDialog title="Sign out everywhere?" message="Every session, including this browser, will end immediately."
      confirmLabel="Sign out everywhere" onCancel={() => setConfirm(false)} onConfirm={() => revoke()}/>}
  </>;
}
