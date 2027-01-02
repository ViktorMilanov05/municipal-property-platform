import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PropertyFilters from '../components/PropertyFilters';
import PropertyMap from '../components/PropertyMap';
import PropertyInfo from '../components/PropertyInfo';
import { usePropertyList } from '../components/usePropertyList';
import { ErrorNotice, Loading, Pagination, Status } from '../components/CatalogFeedback';
import { priceLabel, TYPE_LABELS } from '../components/catalogLabels';
import { assetUrl } from '../api/catalogApi';

function Details({ property, onClose }) {
  const panel = useRef(null);
  useLayoutEffect(() => {
    const dialog = panel.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="property-details" aria-labelledby="property-name" ref={panel}
    onCancel={onClose} onClick={event => { if (event.target === panel.current) onClose(); }}>
    <article>
      <header><Status value={property.status}/>
        <button type="button" className="secondary" onClick={onClose}>Close</button>
      </header>
      <h2 id="property-name">{property.title}</h2>
      <PropertyInfo property={property}/>
      <Link className="button" to={'/properties/' + property._id}>Open full page</Link>
    </article>
  </dialog>;
}

export default function DemoPublicCatalog() {
  const list = usePropertyList();
  const [selected, setSelected] = useState(null);
  const [highlighted, highlight] = useState(null);
  const results = useRef(null);
  return <>
    <header className="page-heading"><h1>Public catalog</h1>
      {!list.loading && !list.error && <p className="muted" role="status">{list.data.total} {list.data.total === 1 ? 'property' : 'properties'}</p>}
    </header>
    <PropertyFilters value={list.filters} onChange={list.changeFilters} categories={list.categories}/>
    <ErrorNotice error={list.error}/>
    <div ref={results} tabIndex={-1} className="catalog-layout">
      {list.loading ? <Loading/> : !list.data.items.length ?
        <p className="empty">No properties match your search. Try another district or clear the filters.</p> : <>
        <section aria-label="Properties">
          {list.data.items.map((p, index) => <button key={p._id}
            className={highlighted === p._id ? 'listing is-current' : 'listing'} aria-haspopup="dialog"
            onMouseEnter={() => highlight(p._id)} onMouseLeave={() => highlight(null)}
            onFocus={() => highlight(p._id)} onBlur={() => highlight(null)} onClick={() => setSelected(p)}>
            <span className="map-key">{index + 1}</span>
            {p.photos[0] && <img className="listing-thumb" src={assetUrl(p.photos[0])} alt="" loading="lazy"/>}
            <span className="listing-info">
              <small>{p.category?.name} · {TYPE_LABELS[p.type]}</small>
              <strong>{p.title}</strong>
              <span>{p.district} · {p.area} m²</span>
            </span>
            <span className="listing-price">{priceLabel(p)}<Status value={p.status}/></span>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M5 2l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.5"/>
            </svg>
          </button>)}
          <Pagination page={list.page} totalPages={list.data.totalPages} onChange={page => {
            list.setPage(page);
            results.current.focus({ preventScroll: true });
            results.current.scrollIntoView({ block: 'start' });
          }}/>
        </section>
        <section className="map-side" aria-label="Map of this page of results">
          <PropertyMap properties={list.data.items} onSelect={setSelected} highlighted={highlighted} onHighlight={highlight} height="100%"/>
        </section>
      </>}
    </div>
    {selected && <Details property={selected} onClose={() => setSelected(null)}/>}
  </>;
}
