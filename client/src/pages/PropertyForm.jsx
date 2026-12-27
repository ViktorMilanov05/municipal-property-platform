import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { assetUrl, catalogApi, downloadFile } from '../api/catalogApi';
import PropertyMap from '../components/PropertyMap';
import { ErrorNotice, Loading, Status } from '../components/CatalogFeedback';
import { DISTRICTS } from '../components/catalogLabels';

const empty = {
  title: '', address: '', district: '', category: '', area: '', price: '',
  type: 'rent', actNumber: '', description: '', lat: '', lng: ''
};

function formValues(property) {
  return {
    title: property.title, address: property.address, district: property.district,
    category: property.category?._id || '', area: property.area,
    price: property.currency && property.currency !== 'EUR' && property.status === 'available' ? '' : property.price,
    type: property.type, actNumber: property.actNumber,
    description: property.description, lat: property.coordinates.lat, lng: property.coordinates.lng
  };
}

export default function PropertyForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(empty);
  const [property, setProperty] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const editable = !id || property?.status === 'available';
  const hasLocation = Number.isFinite(form.lat) && Number.isFinite(form.lng);
  const oldCurrency = property?.currency && property.currency !== 'EUR';

  useEffect(() => {
    catalogApi.categories().then(setCategories).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    if (!id) {
      setForm(empty);
      setProperty(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    catalogApi.property(id, { staff: true })
      .then(p => { setProperty(p); setForm(formValues(p)); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  function change(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
    setMessage('');
  }

  async function save(e) {
    e.preventDefault();
    if (!hasLocation) {
      setError('Select a location on the map.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const { lat, lng, area, price, ...details } = form;
      const data = {
        ...details,
        coordinates: { lat, lng },
        currency: 'EUR',
        area: Number(area),
        price: Number(price)
      };

      if (id) {
        const updated = await catalogApi.updateProperty(id, data);
        setProperty(updated);
        setMessage('Changes saved.');
      } else {
        const created = await catalogApi.createProperty(data);
        navigate('/staff/properties/' + created._id, { replace: true });
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadFile(kind, e) {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    setSaving(true);
    setError('');
    try {
      const updated = await catalogApi.upload(id, kind, file);
      setProperty(updated);
      setMessage('File uploaded.');
    } catch (e) {
      setError(e.message);
    } finally {
      input.value = '';
      setSaving(false);
    }
  }

  if (loading) return <Loading/>;
  if (id && !property) return <ErrorNotice error={error || 'Property not found.'}/>;

  return <>
    <Link className="back-link" to="/staff/properties">← Back to properties</Link>
    <header className="page-heading">
      <h1>{id ? property.title : 'New Property'}</h1>
      {property && <Status value={property.status}/>}
    </header>
    <ErrorNotice error={error}/>
    {message && <div className="notice success" role="status">{message}</div>}
    {!editable && <div className="notice">This property cannot be edited in its current status.</div>}
    {oldCurrency && editable && <div className="notice">This property uses an older currency. Enter the current price in euros before saving.</div>}

    <form className="property-form" onSubmit={save}>
      <fieldset disabled={!editable || saving}>
        <section className="panel">
          <div className="panel-heading"><h2>Property Details</h2></div>
          <div className="form-grid">
            <label className="span-two">Title<input required maxLength={150} value={form.title} onChange={e => change('title', e.target.value)}/></label>
            <label>Category<select aria-label="Category" required value={form.category} onChange={e => change('category', e.target.value)}>
              <option value="">Select a category</option>
              {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select></label>
            <label>Deed Number<input required maxLength={100} value={form.actNumber} onChange={e => change('actNumber', e.target.value)}/></label>
            <label>Area (m²)<input type="number" step="any" min=".01" required value={form.area} onChange={e => change('area', e.target.value)}/></label>
            <label>Offer Type<select value={form.type} onChange={e => change('type', e.target.value)}><option value="rent">Rent</option><option value="sale">Sale</option></select></label>
            <label className="span-two">{form.type === 'rent' ? 'Monthly Rent' : 'Sale Price'} ({!editable && oldCurrency ? property.currency : '€'})<input type="number" min="0" step=".01" required value={form.price} onChange={e => change('price', e.target.value)}/></label>
            <label className="span-two">Description<textarea rows={3} maxLength={3000} value={form.description} onChange={e => change('description', e.target.value)}/></label>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Location</h2></div>
          <div className="form-grid">
            <label className="span-two">Address<input required maxLength={250} value={form.address} onChange={e => change('address', e.target.value)}/></label>
            <label className="span-two">District<input aria-label="District" required list="districts" maxLength={100} value={form.district} onChange={e => change('district', e.target.value)}/>
              <datalist id="districts">{DISTRICTS.map(d => <option key={d} value={d}/>)}</datalist>
            </label>
            <div className="span-two">
              <p className="muted">{editable ? (hasLocation ? 'Location selected. Click the map to change it.' : 'Click the map to select the property location.') : 'Property location'}</p>
              <PropertyMap height={300} selectedCoordinates={{ lat: form.lat, lng: form.lng }}
                onPick={editable ? c => { if (!saving) { setForm(f => ({ ...f, ...c })); setMessage(''); } } : undefined}
                properties={property && !editable ? [property] : []}/>
            </div>
          </div>
        </section>
        {editable && <div className="form-actions"><Link className="button secondary" to="/staff/properties">Cancel</Link><button disabled={saving || !hasLocation}>{saving ? 'Saving…' : id ? 'Save Changes' : 'Create Property'}</button></div>}
      </fieldset>
    </form>

    {id ? <section className="panel attachments">
      <div className="panel-heading"><h2>Photos and Documents</h2></div>
      <div className="form-body">
        {editable && <>
          <label>Upload photo<input disabled={saving} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => uploadFile('photos', e)}/></label>
          <label>Upload PDF document<input disabled={saving} type="file" accept="application/pdf" onChange={e => uploadFile('documents', e)}/></label>
          <p className="muted">Up to 10 MB per file. Upload only public documents without personal data.</p>
        </>}
        {!property.photos.length && !property.documents.length && <p className="muted">No files uploaded.</p>}
        <div className="photo-grid">
          {property.photos.map(file => <div className="photo-item" key={file._id}>
            {property.status !== 'archived' && <img src={assetUrl(file)} alt={file.name}/>}
            <button type="button" className="text-button" onClick={() => downloadFile(id, file, true).catch(e => setError(e.message))}>{file.name}</button>
          </div>)}
        </div>
        <ul className="file-list">{property.documents.map(file => <li key={file._id}><button type="button" className="text-button" onClick={() => downloadFile(id, file, true).catch(e => setError(e.message))}>↓ {file.name}</button></li>)}</ul>
      </div>
    </section> : <p className="muted">You can upload photos and documents after creating the property.</p>}
  </>;
}
