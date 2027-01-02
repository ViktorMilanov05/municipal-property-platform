import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { reviewApi } from '../api/reviewApi';
import { ErrorNotice, Loading, Status } from '../components/CatalogFeedback';
import { TYPE_LABELS } from '../components/catalogLabels';
import { useLoaded } from '../components/useLoaded';
import './review.css';

const AUCTION_LABELS = { open: 'Open', awaiting_result: 'Awaiting result', closed: 'Closed' };
const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const price = a => euro.format(a.startingPriceMinor / 100) + (a.property?.type === 'rent' ? ' / month' : '');
const dateTime = value => new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
// Formats local time for a datetime-local input, rounded up to the next minute.
function localInput(time) {
  const d = new Date(time + 60_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const loadAuctions = (key, signal) => reviewApi.auctions(signal);

async function loadCandidates(property, signal) {
  const query = { status: 'under_review', limit: 100, property };
  const first = await reviewApi.applications(query, signal);
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page++) items.push(...(await reviewApi.applications({ ...query, page }, signal)).items);
  const groups = new Map();
  for (const item of items) {
    if (item.property?.status !== 'available') continue;
    const group = groups.get(item.property._id) ?? { property: item.property, applications: [] };
    group.applications.push(item);
    groups.set(item.property._id, group);
  }
  return [...groups.values()].filter(group => group.applications.length > 1);
}

export function Auctions() {
  const { data, error } = useLoaded(loadAuctions, '');
  return <>
    <header className="page-heading"><h1>Auctions</h1><Link className="button" to="/staff/auctions/new">+ New auction</Link></header>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data && <section className="panel">{!data.length ? <p className="empty">No auctions yet.</p> :
      <div className="table-scroll"><table>
        <thead><tr><th>Property</th><th>Starting price</th><th>Deadline</th><th>Participants</th><th>Status</th></tr></thead>
        <tbody>{data.map(item => <tr key={item._id}>
          <td><Link className="table-link" to={'/staff/auctions/' + item._id}>{item.property?.title ?? 'Property removed'}</Link>
            <small>{item.property?.address}</small></td>
          <td data-label="Starting price">{price(item)}</td>
          <td data-label="Deadline">{dateTime(item.deadline)}</td>
          <td data-label="Participants">{item.participants.length}</td>
          <td data-label="Status"><span className={'status status-' + item.status}>{AUCTION_LABELS[item.status]}</span></td>
        </tr>)}</tbody>
      </table></div>}</section>}
  </>;
}

export function NewAuction() {
  const [params, setParams] = useSearchParams();
  const { data, error } = useLoaded(loadCandidates, '');
  const id = params.get('property') ?? '';
  const selected = data?.find(group => group.property._id === id);
  return <>
    <Link className="back-link" to="/staff/auctions">← Auctions</Link>
    <h1>New auction</h1>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data && <section className="panel property-form"><div className="form-body">
      <p className="muted">An auction needs an available property with at least two applications under review.</p>
      {!data.length ? <p>No property qualifies yet. <Link to="/staff/applications?status=submitted">Review submitted applications</Link></p> : <>
        <label>Property<select value={selected ? id : ''} onChange={e => setParams(e.target.value ? { property: e.target.value } : {}, { replace: true })}>
          <option value="">Select a property</option>
          {data.map(({ property, applications }) => <option key={property._id} value={property._id}>
            {property.title} · {TYPE_LABELS[property.type]} · {applications.length} applications</option>)}
        </select></label>
        {id && !selected && <p role="alert">The chosen property does not have two applications under review yet.</p>}
        {selected && <AuctionTerms key={id} group={selected}/>}
      </>}
    </div></section>}
  </>;
}

function AuctionTerms({ group: { property, applications } }) {
  const navigate = useNavigate();
  const [chosen, setChosen] = useState(() => applications.map(item => item._id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const auction = await reviewApi.createAuction({
        property: property._id, applications: chosen,
        startingPriceMinor: Math.round(Number(fields.get('price')) * 100),
        deadline: new Date(fields.get('deadline')).toISOString()
      });
      navigate('/staff/auctions/' + auction._id, { replace: true, state: { notificationSent: auction.notificationSent } });
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <form className="review-form" onSubmit={submit}>
    <fieldset disabled={busy}>
      <label>{property.type === 'rent' ? 'Starting monthly rent (€)' : 'Starting price (€)'}
        <input name="price" type="number" step="0.01" min="0.01" required defaultValue={property.price.toFixed(2)}/></label>
      <label>Deadline<input name="deadline" type="datetime-local" required min={localInput(Date.now())}/></label>
    </fieldset>
    <fieldset disabled={busy} className="participants"><legend>Participants</legend>
      {applications.map(item => <label key={item._id} className="choice">
        <input type="checkbox" checked={chosen.includes(item._id)}
          onChange={e => setChosen(e.target.checked ? [...chosen, item._id] : chosen.filter(value => value !== item._id))}/>
        <span>{item.applicant?.name ?? 'Account removed'}<small>{item.applicant?.email}</small></span>
      </label>)}
    </fieldset>
    <p className="muted">Opening the auction reserves the property and emails the participants.</p>
    <ErrorNotice error={error}/>
    <div className="form-actions"><button disabled={busy || chosen.length < 2}>{busy ? 'Please wait…' : 'Open auction'}</button></div>
  </form>;
}

function Result({ auction, onSave }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try { onSave(await reviewApi.recordWinner(auction._id, fields)); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <section className="panel"><div className="panel-heading"><h2>Record result</h2></div>
    <form className="form-body" onSubmit={submit}>
      <label>Winner<select name="applicationId" required defaultValue="" disabled={busy}>
        <option value="" disabled>Choose the winner</option>
        {auction.participants.map(item => <option key={item._id} value={item._id}>
          {item.applicant?.name ?? 'Account removed'} · {item.applicant?.email}</option>)}
      </select></label>
      <label>Note to the winner (optional)<textarea name="note" rows="2" maxLength={1000} disabled={busy} placeholder="For example, the winning price"/></label>
      <p className="muted">This is final. The winner is approved, the other participants are rejected and everyone is notified by email.</p>
      <ErrorNotice error={error}/>
      <div className="form-actions"><button disabled={busy}>{busy ? 'Saving…' : 'Record winner'}</button></div>
    </form>
  </section>;
}

export function AuctionDetails() {
  const { id } = useParams();
  const { state } = useLocation();
  const { data, error, setData } = useLoaded(reviewApi.auction, id);
  const sent = data?.notificationSent ?? state?.notificationSent;
  return <>
    <Link className="back-link" to="/staff/auctions">← Auctions</Link>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data && <>
      <header className="page-heading">
        <div><h1>{data.property?.title ?? 'Property removed'}</h1><p>{data.property?.address}</p></div>
        <span className={'status status-' + data.status}>{AUCTION_LABELS[data.status]}</span>
      </header>
      {sent === false && <p role="status" className="notice">Saved. At least one email could not be sent.</p>}
      {data.winner && data.property?.status === 'in_procedure' && <p className="notice success">
        The winning application is ready for a contract. <Link to={'/staff/contracts/new?applicationId=' + data.winner}>Create contract →</Link></p>}
      <section className="panel">
        <div className="panel-heading"><h2>Starting price {price(data)}</h2><span>Deadline {dateTime(data.deadline)}</span></div>
        <div className="table-scroll"><table>
          <thead><tr><th>Participant</th><th>Applied</th><th>Application</th></tr></thead>
          <tbody>{data.participants.map(item => <tr key={item._id}>
            <td><Link className="table-link" to={'/staff/applications/' + item._id}>{item.applicant?.name ?? 'Account removed'}</Link>
              <small>{item.applicant?.email}</small></td>
            <td data-label="Applied">{dateTime(item.createdAt)}</td>
            <td data-label="Application"><Status value={item.status}/>{item._id === data.winner && <small>Winner</small>}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      {data.status === 'awaiting_result' && <Result auction={data} onSave={setData}/>}
      {data.status === 'open' && <p className="muted">The result can be recorded after the deadline. Reload this page then.</p>}
    </>}
  </>;
}
