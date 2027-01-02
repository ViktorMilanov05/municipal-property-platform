import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { citizenApi } from '../api/citizenApi';
import { ErrorNotice, Loading, Status } from '../components/CatalogFeedback';
import { APPLICATION_LABELS, priceLabel, TYPE_LABELS } from '../components/catalogLabels';

const date = value => new Date(value).toLocaleString();

function Application({ item, onChange }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const p = item.property;
  async function attach(event) {
    const input = event.target;
    if (!input.files[0]) return;
    setBusy(true);
    setError('');
    try { onChange(await citizenApi.attach(item._id, input.files[0])); }
    catch (e) { setError(e.message); }
    finally { input.value = ''; setBusy(false); }
  }
  return <article className="panel">
    <div className="panel-heading">
      <h2>{p ? <Link to={'/properties/' + p._id}>{p.title}</Link> : 'Property removed'}</h2>
      <Status value={item.status}/>
    </div>
    <div className="form-body">
      <p className="muted">{TYPE_LABELS[item.type]}{p && ' · ' + p.address + ' · ' + priceLabel(p)}</p>
      <p className="user-text">{item.message}</p>
      <div><h3>History</h3><ul className="file-list">{item.history.map((step, index) => <li key={index}>
        <span>{APPLICATION_LABELS[step.status]}{step.note && ': ' + step.note}</span><small>{date(step.date)}</small>
      </li>)}</ul></div>
      {!!item.documents.length && <div><h3>Documents</h3><ul className="file-list">{item.documents.map(file => <li key={file._id}>
        <button className="text-button" onClick={() => citizenApi.download(item._id, file).catch(e => setError(e.message))}>↓ {file.name}</button>
      </li>)}</ul></div>}
      {item.status === 'submitted' && item.documents.length < 5 &&
        <label>Add a PDF document<input type="file" accept="application/pdf" disabled={busy} onChange={attach}/></label>}
      <ErrorNotice error={error}/>
    </div>
  </article>;
}

export default function MyApplications() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    citizenApi.applications(controller.signal).then(setItems)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  return <>
    <header className="page-heading"><h1>My applications</h1></header>
    <ErrorNotice error={error}/>
    {!items && !error && <Loading/>}
    {items?.length === 0 && <p className="empty">You have not applied for a property yet. <Link to="/catalog">Browse the catalog</Link></p>}
    {items?.map(item => <Application key={item._id} item={item}
      onChange={updated => setItems(previous => previous.map(a => a._id === updated._id ? updated : a))}/>)}
  </>;
}
