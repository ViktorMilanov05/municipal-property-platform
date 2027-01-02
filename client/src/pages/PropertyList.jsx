import { useState } from 'react';
import { Link } from 'react-router-dom';
import { catalogApi } from '../api/catalogApi';
import PropertyFilters from '../components/PropertyFilters';
import ConfirmDialog from '../components/ConfirmDialog';
import { usePropertyList } from '../components/usePropertyList';
import { ErrorNotice, Loading, Pagination, Status } from '../components/CatalogFeedback';
import { priceLabel, TYPE_LABELS } from '../components/catalogLabels';
export default function PropertyList() {
  const list = usePropertyList(true);
  const [error, setError] = useState('');
  const [archiving, setArchiving] = useState(null);
  const [pendingArchive, setPendingArchive] = useState(null);
  async function archive(p) {
    setArchiving(p._id); setError('');
    try { await catalogApi.archiveProperty(p._id); list.reload(); }
    catch (e) { setError(e.message); }
    finally { setArchiving(null); }
  }
  return <>
    <header className="page-heading"><h1>Properties</h1><Link className="button" to="/staff/properties/new">+ New property</Link></header>
    <PropertyFilters value={list.filters} onChange={list.changeFilters} categories={list.categories} includeArchived />
    <ErrorNotice error={error || list.error} />
    <section className="panel results"><div className="panel-heading"><span className="muted">{list.data.total} properties</span></div>
      {list.loading ? <Loading /> : !list.data.items.length ? <p className="empty">No properties match the filters.</p> : <div className="table-scroll"><table><thead><tr><th>Property / Deed</th><th>District</th><th>Category</th><th>Area</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {list.data.items.map(p => <tr key={p._id}><td data-label=""><Link className="table-link" to={'/staff/properties/' + p._id}>{p.title}</Link><small>{p.actNumber} · {TYPE_LABELS[p.type]}</small></td><td data-label="District">{p.district}</td><td data-label="Category">{p.category?.name || '—'}</td><td data-label="Area">{p.area} m²</td><td data-label="Price">{priceLabel(p)}</td><td data-label="Status"><Status value={p.status} /></td><td data-label=""><div className="table-actions"><Link to={'/staff/properties/' + p._id}>{p.status === 'available' ? 'Edit' : 'View'}</Link>{['available','sold'].includes(p.status) && <button className="text-button danger" disabled={archiving !== null} onClick={() => setPendingArchive(p)}>{archiving === p._id ? '…' : 'Archive'}</button>}</div></td></tr>)}
      </tbody></table></div>}
      <Pagination page={list.page} totalPages={list.data.totalPages} onChange={list.setPage} />
    </section>
    {pendingArchive && <ConfirmDialog
      title="Archive property?"
      message={`Are you sure you want to archive “${pendingArchive.title}”? The property and its history will be preserved.`}
      confirmLabel="Archive"
      onCancel={() => setPendingArchive(null)}
      onConfirm={() => { archive(pendingArchive); setPendingArchive(null); }}
    />}
  </>;
}
