import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { catalogApi } from '../api/catalogApi';
import { citizenApi } from '../api/citizenApi';
import ApplicationForm from '../components/ApplicationForm';
import { ErrorNotice, Loading, Status } from '../components/CatalogFeedback';
import PropertyInfo from '../components/PropertyInfo';
import PropertyMap from '../components/PropertyMap';

function SaveButton({ id, onError }) {
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    citizenApi.watchlist(controller.signal).then(items => setSaved(items.some(p => p._id === id)))
      .catch(e => { if (!controller.signal.aborted) onError(e.message); });
    return () => controller.abort();
  }, [id, onError]);
  async function toggle() {
    setBusy(true);
    onError('');
    try {
      await (saved ? citizenApi.unsave(id) : citizenApi.save(id));
      setSaved(!saved);
    } catch (e) { onError(e.message); }
    finally { setBusy(false); }
  }
  return <button type="button" className="secondary" disabled={busy || saved === null} onClick={toggle}>
    {saved ? '♥ Remove from favourites' : '♡ Add to favourites'}
  </button>;
}

export default function PropertyDetails({ user }) {
  const { id } = useParams();
  const location = useLocation();
  const [property, setProperty] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setProperty(null);
    setError('');
    catalogApi.property(id, { signal: controller.signal }).then(setProperty)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id]);
  const onMap = useMemo(() => property ? [property] : [], [property]);
  const citizen = user?.role === 'citizen';
  return <>
    <Link className="back-link" to="/catalog">← Back to the catalog</Link>
    <ErrorNotice error={error}/>
    {!property && !error && <Loading/>}
    {property && <>
      <header className="page-heading"><h1>{property.title}</h1>
        {citizen && <SaveButton id={id} onError={setError}/>}
      </header>
      <div className="property-page">
        <article className="property-info"><Status value={property.status}/><PropertyInfo property={property}/></article>
        <div className="property-side">
          <PropertyMap properties={onMap} height={320}/>
          {property.status !== 'available' ? <p className="notice">This property is not open for applications.</p>
            : citizen ? <ApplicationForm property={property} key={id}/>
            : !user && <p className="notice"><Link to="/login" state={{ from: location.pathname }}>Sign in</Link> to save this property or apply for it.</p>}
        </div>
      </div>
    </>}
  </>;
}
