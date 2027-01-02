import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { contractsApi } from '../api/contracts';
import { ErrorNotice, Loading } from '../components/CatalogFeedback';
import { TYPE_LABELS } from '../components/catalogLabels';
import './contracts.css';

const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const money = cents => euro.format(cents / 100);
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
const date = value => dateFormat.format(new Date(value + 'T00:00:00Z'));
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' }).format(new Date());
const listPath = staff => staff ? '/staff/contracts' : '/contracts';

function useContractsData(load, id) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError('');
    setData(null);
    const pending = id ? load(id, signal) : load(signal);
    pending.then(result => { if (!signal.aborted) setData(result); })
      .catch(err => { if (!signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [load, id]);
  return { data, error, setData };
}

export function Contracts({ staff = false }) {
  const { data, error } = useContractsData(staff ? contractsApi.list : contractsApi.mine);
  const [filter, setFilter] = useState('');
  const items = data?.filter(item => !filter || item.type === filter);
  return <>
    <header className="page-heading">
      <h1>{staff ? 'Contracts' : 'My contracts'}</h1>
      {staff && <Link className="button" to="/staff/contracts/new">+ New contract</Link>}
    </header>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data && <section className="panel">
      <div className="panel-heading">
        <h2>{items.length} {items.length === 1 ? 'contract' : 'contracts'}</h2>
        <select className="contract-filter" aria-label="Contract type" value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="">All types</option><option value="rent">Rent</option><option value="sale">Sale</option>
        </select>
      </div>
      {!items.length ? <p className="empty">{filter ? 'No contracts match this filter.' : 'No contracts yet.'}</p> :
        <div className="table-scroll"><table>
          <thead><tr><th>Property</th>{staff && <th>Citizen</th>}<th>Terms</th><th>Outstanding</th><th>Next due</th></tr></thead>
          <tbody>{items.map(item => <tr key={item._id}>
            <td><Link className="table-link" to={listPath(staff) + '/' + item._id}>{item.property.title}</Link>
              <small>{item.property.address}</small></td>
            {staff && <td data-label="Citizen">{item.citizenName}</td>}
            <td data-label="Terms">{money(item.amountMinor)} {item.type === 'rent' ? '/ month' : '· Sale'}
              <small>{date(item.startDate)}{item.endDate && ' – ' + date(item.endDate)}</small></td>
            <td data-label="Outstanding">{money(item.outstandingMinor)}</td>
            <td data-label="Next due">{item.nextDueDate ? date(item.nextDueDate) : 'Paid in full'}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
  </>;
}

export function NewContract() {
  const { data, error } = useContractsData(contractsApi.eligible);
  const [params] = useSearchParams();
  const [id, setId] = useState(params.get('applicationId') || '');
  const selected = data?.find(item => item._id === id);
  return <>
    <Link className="back-link" to="/staff/contracts">← Contracts</Link>
    <h1>New contract</h1>
    <ErrorNotice error={error}/>
    {!data && !error && <Loading/>}
    {data?.length === 0 && <p className="panel empty">No approved applications are ready for a contract.</p>}
    {!!data?.length && <section className="panel property-form">
      <div className="form-body">
        <label>Approved application
          <select value={selected ? id : ''} onChange={event => setId(event.target.value)}>
            <option value="">Select an application</option>
            {data.map(item => <option key={item._id} value={item._id}>
              {item.property.title} · {item.citizenName} · {TYPE_LABELS[item.type]} · {item._id.slice(-6)}
            </option>)}
          </select>
        </label>
        {id && !selected && <p role="alert">This application is no longer available.</p>}
        {selected && <Terms key={id} application={selected}/>}
      </div>
    </section>}
  </>;
}

function Terms({ application }) {
  const navigate = useNavigate();
  const rent = application.type === 'rent';
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [startDate, setStartDate] = useState(today);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      if (preview) {
        const result = await contractsApi.create(preview.terms);
        navigate('/staff/contracts/' + result._id, { replace: true, state: { notificationSent: result.notificationSent } });
      } else {
        const terms = {
          applicationId: application._id, type: application.type, startDate,
          amountMinor: Math.round(Number(fields.get('price')) * 100)
        };
        if (rent) {
          terms.endDate = fields.get('end');
          terms.firstDueDate = fields.get('firstDue');
        }
        const payments = await contractsApi.preview(terms);
        setPreview({ terms, payments });
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <form className="contract-terms" onSubmit={submit}>
    <p>{application.property.address}</p>
    <fieldset disabled={busy || !!preview}>
      <label>{rent ? 'Monthly rent (€)' : 'Sale price (€)'}
        <input name="price" type="number" step="0.01" min="0.01" required defaultValue={application.property.price.toFixed(2)}/>
      </label>
      <label>{rent ? 'Start date' : 'Sale and payment due date'}
        <input type="date" required value={startDate} onChange={event => setStartDate(event.target.value)}/>
      </label>
      {rent && <>
        <label>End date (inclusive)<input name="end" type="date" required min={startDate}/></label>
        <label>First payment due<input key={startDate} name="firstDue" type="date" required min={startDate} defaultValue={startDate}/></label>
      </>}
    </fieldset>
    {preview && <section className="contract-preview">
      <h2>Payment schedule · {money(preview.payments.length * preview.terms.amountMinor)} total</h2>
      <ol>{preview.payments.map(payment => <li key={payment.dueDate}>
        <span>{date(payment.dueDate)}</span><strong>{money(payment.amountMinor)}</strong>
      </li>)}</ol>
      <p>Creating this contract will mark the property as {rent ? 'rented' : 'sold'} and notify {application.citizenName}.</p>
    </section>}
    <ErrorNotice error={error}/>
    <div className="form-actions">
      {preview && <button type="button" className="secondary" disabled={busy} onClick={() => { setPreview(null); setError(''); }}>Edit terms</button>}
      <button disabled={busy}>{busy ? 'Please wait…' : preview ? 'Create contract' : 'Review schedule'}</button>
    </div>
  </form>;
}

function PaymentDialog({ contract, payment, onSave, onClose }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remaining = payment.amountMinor - payment.paidMinor;
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function record(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const updated = await contractsApi.record(contract._id, payment._id, {
        amountMinor: Math.round(Number(fields.get('amount')) * 100),
        paidOn: fields.get('paidOn'), expectedPaidMinor: payment.paidMinor
      });
      onSave(updated);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="confirm-dialog" aria-labelledby="record-heading"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form className="contract-terms" onSubmit={record}>
      <h2 id="record-heading">Record payment</h2>
      <div>{contract.property.title} · Due {date(payment.dueDate)}<br/>Outstanding {money(remaining)}</div>
      <label>Amount received (€)<input type="number" step="0.01" min="0.01" max={(remaining / 100).toFixed(2)}
        required name="amount" defaultValue={(remaining / 100).toFixed(2)}/></label>
      <label>Received on<input type="date" required name="paidOn" defaultValue={today()} max={today()}/></label>
      <ErrorNotice error={error}/>
      <div className="confirm-actions">
        <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button disabled={busy}>{busy ? 'Saving…' : 'Save payment'}</button>
      </div>
    </form>
  </dialog>;
}

export function ContractDetails({ staff = false }) {
  const { id } = useParams();
  const { state } = useLocation();
  const { data: contract, error, setData } = useContractsData(contractsApi.details, id);
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(false);
  const rent = contract?.type === 'rent';
  const currentDate = today();
  return <>
    <Link className="back-link" to={listPath(staff)}>← {staff ? 'Contracts' : 'My contracts'}</Link>
    <ErrorNotice error={error}/>
    {!contract && !error && <Loading/>}
    {contract && contract._id === id && <>
      {state?.notificationSent === false && <p className="notice" role="status">Contract created. The email could not be sent.</p>}
      <header className="page-heading">
        <div><h1>{contract.property.title}</h1><p>{contract.property.address}</p></div>
        <strong>{contract.citizenName}</strong>
      </header>
      <dl className="panel contract-summary">
        <div><dt>{rent ? 'Rental period' : 'Sale date'}</dt>
          <dd>{date(contract.startDate)}{rent && ' – ' + date(contract.endDate)}</dd></div>
        <div><dt>{rent ? 'Monthly rent' : 'Sale price'}</dt><dd>{money(contract.amountMinor)}</dd></div>
        <div><dt>Outstanding balance</dt><dd>{money(contract.outstandingMinor)}</dd></div>
        <div><dt>Next payment due</dt><dd>{contract.nextDueDate ? date(contract.nextDueDate) : 'Paid in full'}</dd></div>
      </dl>
      {saved && <p role="status" className="notice success">Payment recorded.</p>}
      <section className="panel">
        <div className="panel-heading"><h2>Payment schedule</h2></div>
        <div className="table-scroll"><table>
          <thead><tr><th>Due date</th><th>Amount</th><th>Received</th><th>Balance</th><th>Status</th>{staff && <th>Action</th>}</tr></thead>
          <tbody>{contract.payments.map(payment => {
            const balance = payment.amountMinor - payment.paidMinor;
            const overdue = balance > 0 && payment.dueDate < currentDate;
            return <tr key={payment._id}>
              <td data-label="Due date">{date(payment.dueDate)}</td>
              <td data-label="Amount">{money(payment.amountMinor)}</td>
              <td data-label="Received">{money(payment.paidMinor)}
                {payment.receipts.map((receipt, index) => <small key={index}>{date(receipt.paidOn)} · {money(receipt.amountMinor)}</small>)}</td>
              <td data-label="Balance">{money(balance)}</td>
              <td data-label="Status"><span className={'status ' + (overdue ? 'status-sold' : 'status-available')}>
                {!balance ? 'Paid' : overdue ? 'Overdue' : payment.paidMinor ? 'Partially paid' : 'Pending'}
              </span></td>
              {staff && <td>{balance > 0 && <button className="text-button" onClick={() => { setSelected(payment); setSaved(false); }}>Record payment</button>}</td>}
            </tr>;
          })}</tbody>
        </table></div>
      </section>
      {selected && <PaymentDialog contract={contract} payment={selected} onClose={() => setSelected(null)}
        onSave={updated => { setData(updated); setSelected(null); setSaved(true); }}/>}
    </>}
  </>;
}
