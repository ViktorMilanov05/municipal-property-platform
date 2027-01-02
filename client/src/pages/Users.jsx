import { useEffect, useState } from 'react';
import { request } from '../api/client';
import { ErrorNotice, Loading, Pagination } from '../components/CatalogFeedback';

export default function Users({ user }) {
  const [query, setQuery] = useState({ q: '', page: 1 });
  const [data, setData] = useState(null);
  const [target, setTarget] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    request('/users', { query, signal: controller.signal }).then(setData)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [query]);
  function select(item) {
    setTarget(item);
    setError('');
    setNotice('');
  }
  async function change(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const updated = await request('/users/' + target.id + '/role', { method: 'PATCH', body });
      select(null);
      setNotice(updated.email + ' is now ' + updated.role + '. Previous sessions have been revoked.');
      setQuery({ ...query });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <>
    <header className="page-heading"><h1>Users</h1><p>{data?.total ?? '…'} verified accounts</p></header>
    <form className="user-search" onSubmit={e => {
      e.preventDefault();
      select(null);
      setQuery({ q: e.currentTarget.elements.q.value, page: 1 });
    }}>
      <input type="search" name="q" maxLength={80} aria-label="Name or email" placeholder="Name or email" disabled={busy}/>
      <button disabled={busy}>Search</button>
    </form>
    {target && <form className="panel form-body" onSubmit={change} key={target.id}>
      <h2>Change access for {target.email}</h2>
      <p>Saving a new role signs this user out on every device.</p>
      <label>New role<select required name="role" defaultValue="">
        <option value="" disabled>Choose role</option>
        {['citizen','staff','admin'].filter(r => r !== target.role).map(r => <option key={r}>{r}</option>)}
      </select></label>
      <label>Your administrator password<input name="password" type="password" required autoComplete="current-password"/></label>
      <div className="form-actions"><button type="button" className="secondary" disabled={busy} onClick={() => select(null)}>Cancel</button>
        <button disabled={busy}>Save role</button></div>
    </form>}
    <ErrorNotice error={error}/>
    {notice && <p role="status" className="notice">{notice}</p>}
    {!data && !error && <Loading/>}
    {data && <section className="panel"><div className="table-scroll"><table>
      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th></tr></thead>
      <tbody>{data.items.map(item => <tr key={item.id}>
        <td data-label="">{item.name}</td><td data-label="Email">{item.email}</td><td data-label="Role">{item.role}</td>
        <td data-label="">{item.id === user.id ? 'You' : <button disabled={busy} className="text-button" onClick={() => select(item)}>Change role</button>}</td>
      </tr>)}</tbody></table></div>
      {!data.total && <p className="empty">No matching accounts.</p>}
      {!target && <Pagination page={query.page} totalPages={data.totalPages} onChange={page => setQuery({ ...query, page })}/>}
    </section>}
  </>;
}
