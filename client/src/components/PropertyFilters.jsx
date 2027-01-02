import { useId, useState } from 'react';
import { STATUS_LABELS, TYPE_LABELS, DISTRICTS } from './catalogLabels';

export const emptyFilters = { q: '', type: '', category: '', district: '', minArea: '', maxArea: '', status: '' };

export default function PropertyFilters({ value = emptyFilters, onChange, categories = [], includeArchived = false, districts = DISTRICTS }) {
  const id = useId();
  const [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState(false);
  const extraCount = [value.category, value.status, value.minArea, value.maxArea].filter(Boolean).length;

  function change(key, val) {
    setMessage('');
    onChange({ ...value, [key]: val });
  }
  function submit(e) {
    e.preventDefault();
    if (value.minArea !== '' && value.maxArea !== '' && +value.minArea > +value.maxArea) {
      setExpanded(true);
      setMessage('Minimum area must not exceed maximum area.');
      return;
    }
    onChange({ ...value }, true);
  }
  return <form className="catalog-filters" onSubmit={submit}>
    <div className="search-bar">
      <label className="filter-search">Search
        <input type="search" placeholder="Address, property or deed number" value={value.q} maxLength={100} onChange={e => change('q', e.target.value)}/>
      </label>
      <label>District
        <input list={id + '-districts'} placeholder="All districts" value={value.district} maxLength={100} onChange={e => change('district', e.target.value)}/>
        <datalist id={id + '-districts'}>{districts.map(d => <option key={d} value={d}/>)}</datalist>
      </label>
      <label>Offer type
        <select value={value.type} onChange={e => change('type', e.target.value)}>
          <option value="">Rent or sale</option>
          {Object.entries(TYPE_LABELS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </label>
      <div className="filter-actions">
        <button type="button" className="secondary" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M1 6h4m5 0h9M1 14h9m5 0h4"/><circle cx="7.5" cy="6" r="2.5"/><circle cx="12.5" cy="14" r="2.5"/>
          </svg>
          Filters{extraCount > 0 && ' (' + extraCount + ')'}
        </button>
        <button type="submit">Search</button>
        <button type="button" className="text-button" onClick={() => { setMessage(''); onChange({ ...emptyFilters }, true); }}>Clear</button>
      </div>
    </div>
    <div className="filter-fields" id={id} hidden={!expanded}>
      <label>Category<select value={value.category} onChange={e => change('category', e.target.value)}>
        <option value="">All categories</option>
        {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
      </select></label>
      <label>Status<select value={value.status} onChange={e => change('status', e.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(STATUS_LABELS).filter(([v]) => includeArchived || v !== 'archived').map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select></label>
      <label>Min. area (m²)<input type="number" min="0" step="any" value={value.minArea} onInvalid={() => setExpanded(true)} onChange={e => change('minArea', e.target.value)} placeholder="No minimum"/></label>
      <label>Max. area (m²)<input type="number" min="0" step="any" value={value.maxArea} onInvalid={() => setExpanded(true)} onChange={e => change('maxArea', e.target.value)} placeholder="No maximum"/></label>
    </div>
    {message && <p className="error-text" role="alert">{message}</p>}
  </form>;
}
