import { useEffect, useState } from 'react';
import { catalogApi } from '../api/catalogApi';
import { Loading, ErrorNotice } from '../components/CatalogFeedback';
import ConfirmDialog from '../components/ConfirmDialog';
const initial = { name: '', description: '' };
export default function CategoryManagement() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(initial);
  const [editId, setEditId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  async function reload() { setItems(await catalogApi.categories()); }
  useEffect(() => { reload().catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  function reset() { setForm(initial); setEditId(null); }
  async function save(e) {
    e.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      if (editId) await catalogApi.updateCategory(editId, form);
      else await catalogApi.createCategory(form);
      reset(); setSuccess('Category saved.'); await reload();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  async function remove(item) {
    setError(''); setSuccess(''); setSaving(true);
    try { await catalogApi.deleteCategory(item._id); if (editId === item._id) reset(); await reload(); setSuccess('Category deleted.'); }
    catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  return <><header className="page-heading"><h1>Categories</h1></header>
    <ErrorNotice error={error} />{success && <div className="notice success" role="status">{success}</div>}
    <div className="category-layout"><section className="panel"><div className="panel-heading"><h2>{editId ? 'Edit category' : 'New category'}</h2></div>
      <form className="form-body" onSubmit={save}><label>Name<input required maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Description<textarea rows={4} maxLength={500} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label><div className="form-actions">{editId && <button className="secondary" type="button" onClick={reset}>Cancel</button>}<button disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div></form></section>
      <section className="panel"><div className="panel-heading"><h2>All categories</h2><span className="muted">{items.length}</span></div>{loading ? <Loading /> : items.length ? <ul className="category-list">{items.map(c => <li key={c._id}><div><strong>{c.name}</strong><p>{c.description || 'No description'}</p></div><div className="table-actions"><button className="text-button" disabled={saving} onClick={() => { setEditId(c._id); setForm({ name: c.name, description: c.description }); setSuccess(''); }}>Edit</button><button className="text-button danger" disabled={saving} onClick={() => setPendingDelete(c)}>Delete</button></div></li>)}</ul> : <p className="empty">No categories found.</p>}</section></div>
    {pendingDelete && <ConfirmDialog
      title="Delete category?"
      message={`Are you sure you want to delete “${pendingDelete.name}”?`}
      confirmLabel="Delete"
      onCancel={() => setPendingDelete(null)}
      onConfirm={() => { remove(pendingDelete); setPendingDelete(null); }}
    />}
  </>;
}
