import { useId, useState } from 'react';
import { STATUS_LABELS, TYPE_LABELS, DISTRICTS } from './catalogLabels';

export const emptyFilters = { q: '', type: '', category: '', district: '', minArea: '', maxArea: '', status: '' };
export default function PropertyFilters({ value = emptyFilters, onChange, categories = [], includeArchived = false, districts = DISTRICTS }) {
  const id = useId();
  const [message, setMessage] = useState('');
  function change(key, val) {
    setMessage('');
    const next = { ...value, [key]: val };
    onChange(next);
  }
  function submit(e) {
    e.preventDefault();
    if (value.minArea !== '' && value.maxArea !== '' && +value.minArea > +value.maxArea) { setMessage('Minimum area must not exceed maximum area.'); return; }
    onChange({ ...value }, true);
  }
  return <form className="catalog-filters" onSubmit={submit}>
    <div className="filter-fields">
      <label className="filter-search">Search<input placeholder="Address, property or deed number" value={value.q} maxLength={100} onChange={e => change('q', e.target.value)} /></label>
      <label>Offer Type<select aria-label="Offer Type" value={value.type} onChange={e => change('type', e.target.value)}><option value="">All</option>{Object.entries(TYPE_LABELS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <label>Category<select aria-label="Category" value={value.category} onChange={e => change('category', e.target.value)}><option value="">All</option>{categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
      <label>District<input aria-label="District" list={id + '-districts'} placeholder="All districts" value={value.district} maxLength={100} onChange={e => change('district', e.target.value)} /><datalist id={id + '-districts'}>{districts.map(d => <option key={d} value={d} />)}</datalist></label>
      <label>Status<select aria-label="Status" value={value.status} onChange={e => change('status', e.target.value)}><option value="">All</option>{Object.entries(STATUS_LABELS).filter(([v]) => includeArchived || v !== 'archived').map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <label>Min. area (m²)<input type="number" min="0" step="any" value={value.minArea} onChange={e => change('minArea', e.target.value)} placeholder="No minimum" /></label>
      <label>Max. area (m²)<input type="number" min="0" step="any" value={value.maxArea} onChange={e => change('maxArea', e.target.value)} placeholder="No maximum" /></label>
    </div>
    {message && <p className="error-text" role="alert">{message}</p>}
    <div className="filter-actions"><button type="button" className="secondary" onClick={() => { setMessage(''); onChange({ ...emptyFilters }, true); }}>Clear</button><button type="submit">Apply Filters</button></div>
  </form>;
}
