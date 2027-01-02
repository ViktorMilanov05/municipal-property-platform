import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { citizenApi } from '../api/citizenApi';
import { reviewApi } from '../api/reviewApi';
import ConfirmDialog from '../components/ConfirmDialog';
import { ErrorNotice, Loading, Pagination, Status } from '../components/CatalogFeedback';
import { APPLICATION_LABELS, priceLabel, TYPE_LABELS } from '../components/catalogLabels';
import { useLoaded } from '../components/useLoaded';
import './review.css';

const dateTime = value => new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const loadPage = (search, signal) => reviewApi.applications(Object.fromEntries(new URLSearchParams(search)), signal);

export function ApplicationQueue() {
  const [params, setParams] = useSearchParams();
  const { data, error } = useLoaded(loadPage, params.toString());
  function change(name, value) {
    const next = new URLSearchParams(params);
    if (name !== 'page') next.delete('page');
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next);
  }
  return <>
    <header className="page-heading"><h1>Applications</h1><p>{data ? data.total : '…'} found</p></header>
    <div className="review-filters">
      <label>Status<select value={params.get('status') ?? ''} onChange={e => change('status', e.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(APPLICATION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Type<select value={params.get('type') ?? ''} onChange={e => change('type', e.target.value)}>
        <option value="">All types</option>
        {Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {params.get('property') && <button className="secondary" onClick={() => change('property', '')}>Show all properties</button>}
    </div>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data && <section className="panel">
      {!data.items.length ? <p className="empty">No applications match these filters.</p> :
        <div className="table-scroll"><table>
          <thead><tr><th>Property</th><th>Citizen</th><th>Type</th><th>Submitted</th><th>Status</th></tr></thead>
          <tbody>{data.items.map(item => <tr key={item._id}>
            <td><Link className="table-link" to={'/staff/applications/' + item._id}>{item.property?.title ?? 'Property removed'}</Link>
              <small>{item.property?.address}</small></td>
            <td data-label="Citizen">{item.applicant?.name ?? 'Account removed'}<small>{item.applicant?.email}</small></td>
            <td data-label="Type">{TYPE_LABELS[item.type]}</td>
            <td data-label="Submitted">{dateTime(item.createdAt)}</td>
            <td data-label="Status"><Status value={item.status}/></td>
          </tr>)}</tbody>
        </table></div>}
      {data.totalPages > 1 && <Pagination page={data.page} totalPages={data.totalPages} onChange={page => change('page', page)}/>}
    </section>}
  </>;
}

function Decision({ application, onSave }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const reviewing = application.status === 'under_review';
  const available = application.property?.status === 'available';
  async function decide(status) {
    setPending('');
    setBusy(true);
    setError('');
    try {
      onSave(await reviewApi.decide(application._id, { status, note }));
      setNote('');
      window.scrollTo(0, 0);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="panel">
    <div className="panel-heading"><h2>Decision</h2></div>
    <div className="form-body">
      {reviewing && !available && <p className="notice">This property is no longer available, so the application can only be rejected.</p>}
      <label>{reviewing ? 'Note (required for a rejection)' : 'Note (optional)'}
        <textarea rows="3" maxLength={1000} value={note} disabled={busy} onChange={e => setNote(e.target.value)}/>
        <small>The citizen sees this note.</small>
      </label>
      <ErrorNotice error={error}/>
      <div className="form-actions review-actions">
        {!reviewing && <button disabled={busy} onClick={() => decide('under_review')}>Start review</button>}
        {reviewing && <>
          <button className="secondary danger" disabled={busy || !note.trim()} onClick={() => setPending('rejected')}>Reject</button>
          {available && <>
            <Link className="button secondary" to={'/staff/auctions/new?property=' + application.property._id}>Include in auction</Link>
            <button disabled={busy} onClick={() => setPending('approved')}>Approve</button>
          </>}
        </>}
      </div>
      {pending && <ConfirmDialog title={pending === 'approved' ? 'Approve this application?' : 'Reject this application?'}
        message={'This decision is final. ' + (pending === 'approved' ? 'The property will be reserved and the' : 'The') + ' citizen will be notified by email.'}
        confirmLabel={pending === 'approved' ? 'Approve' : 'Reject'} onConfirm={() => decide(pending)} onCancel={() => setPending('')}/>}
    </div>
  </section>;
}

export function ApplicationReview() {
  const { id } = useParams();
  const { data, error, setData } = useLoaded(reviewApi.application, id);
  const [downloadError, setDownloadError] = useState('');
  const p = data?.property;
  return <>
    <Link className="back-link" to="/staff/applications">← Applications</Link>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data && <>
      <header className="page-heading">
        <div><h1>{p?.title ?? 'Property removed'}</h1><p>{p?.address}</p></div>
        <Status value={data.status}/>
      </header>
      {data.notificationSent !== undefined && <p role="status" className={'notice' + (data.notificationSent ? ' success' : '')}>
        {data.notificationSent ? 'Saved. The citizen has been notified by email.' : 'Saved. The email could not be sent.'}</p>}
      {data.status === 'approved' && p?.status === 'in_procedure' && <p className="notice success">
        This application is ready for a contract. <Link to={'/staff/contracts/new?applicationId=' + data._id}>Create contract →</Link></p>}
      {data.auction && <p className="notice">Decided by auction. <Link to={'/staff/auctions/' + data.auction}>Open auction →</Link></p>}
      <section className="panel">
        <div className="panel-heading"><h2>Application</h2>
          {p && <Link to={'/staff/applications?property=' + p._id}>All applications for this property</Link>}</div>
        <div className="form-body">
          <p><strong>{data.applicant?.name ?? 'Account removed'}</strong> · {data.applicant?.email}</p>
          <p className="muted">{TYPE_LABELS[data.type]}{p && ' · ' + p.area + ' m² · ' + priceLabel(p)}</p>
          <p className="user-text">{data.message}</p>
          <div><h3>Documents</h3>
            {!data.documents.length && <p className="muted">No documents attached.</p>}
            <ul className="file-list">{data.documents.map(file => <li key={file._id}>
              <button className="text-button" onClick={() => {
                setDownloadError('');
                citizenApi.download(data._id, file).catch(err => setDownloadError(err.message));
              }}>↓ {file.name}</button>
            </li>)}</ul>
            <ErrorNotice error={downloadError}/></div>
          <div><h3>History</h3><ul className="file-list">{data.history.map((step, index) => <li key={index}>
            <span>{APPLICATION_LABELS[step.status]}{step.officer && ' by ' + step.officer}{step.note && ': ' + step.note}</span>
            <small>{dateTime(step.date)}</small>
          </li>)}</ul></div>
        </div>
      </section>
      {['submitted', 'under_review'].includes(data.status) && <Decision key={data._id} application={data} onSave={setData}/>}
    </>}
  </>;
}
