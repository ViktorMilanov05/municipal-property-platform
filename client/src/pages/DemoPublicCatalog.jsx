// Standalone demonstration harness only. Person 3 owns the final public catalogue and detail pages.
import { useState } from 'react';
import PropertyFilters from '../components/PropertyFilters';
import PropertyMap from '../components/PropertyMap';
import { usePropertyList } from '../components/usePropertyList';
import { ErrorNotice, Loading, Pagination, Status } from '../components/CatalogFeedback';
import { priceLabel, TYPE_LABELS } from '../components/catalogLabels';
import { assetUrl, downloadFile } from '../api/catalogApi';

export default function DemoPublicCatalog() {
  const list = usePropertyList();
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const visibleSelected = list.data.items.find(p => p._id === selected);
  return <>
    <header className="page-heading"><h1>Public Catalog</h1></header>
    <PropertyFilters value={list.filters} onChange={list.changeFilters} categories={list.categories} />
    <ErrorNotice error={list.error || error} />
    {list.loading ? <Loading /> : <><div className="catalog-layout">
      <section><div className="result-heading"><span className="muted">{list.data.total} results</span></div>
        {!list.data.items.length && <p className="empty">No results found.</p>}
        <div className="property-cards">{list.data.items.map(p => <article className={'property-card' + (selected === p._id ? ' selected' : '')} key={p._id}>
          {p.photos[0] && <img className="card-photo" src={assetUrl(p.photos[0])} alt={p.title} loading="lazy"/>}
          <div className="card-content"><div className="card-top"><span className="muted">{p.category?.name} · {TYPE_LABELS[p.type]}</span><Status value={p.status} /></div><h3>{p.title}</h3><p className="muted">{p.district} · {p.area} m²</p><div className="card-bottom"><strong>{priceLabel(p)}</strong><button className="secondary" onClick={() => setSelected(p._id)}>Details</button></div></div>
        </article>)}</div>
        <Pagination page={list.page} totalPages={list.data.totalPages} onChange={list.setPage}/>
      </section>
      <section className="map-side"><div className="result-heading"><h2>Map</h2><span className="muted">Current page</span></div><PropertyMap properties={list.data.items} onSelect={p => setSelected(p._id)} height={460}/></section>
    </div>{visibleSelected && <section className="panel selected-property"><div className="panel-heading"><h2>{visibleSelected.title}</h2><button className="secondary" onClick={() => setSelected(null)}>Close</button></div><div className="form-body"><p>{visibleSelected.address}</p><p>{visibleSelected.description}</p><p><strong>{priceLabel(visibleSelected)}</strong> · {visibleSelected.area} m² · Deed {visibleSelected.actNumber}</p><div className="photo-grid">{visibleSelected.photos.map(f => <img src={assetUrl(f)} alt={f.name} key={f._id}/>)}</div><ul className="file-list">{visibleSelected.documents.map(f => <li key={f._id}><button className="text-button" onClick={() => downloadFile(visibleSelected._id, f).catch(e => setError(e.message))}>↓ {f.name}</button></li>)}</ul></div></section>}</>}
  </>;
}
