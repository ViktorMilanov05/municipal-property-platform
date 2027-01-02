import { Link } from 'react-router-dom';
import { assetUrl } from '../api/catalogApi';
import { priceLabel, TYPE_LABELS } from './catalogLabels';
import { Status } from './CatalogFeedback';

export default function PropertyLink({ property: p }) {
  return <Link className="button listing" to={'/properties/' + p._id}>
    {p.photos[0] && <img className="listing-thumb" src={assetUrl(p.photos[0])} alt="" loading="lazy"/>}
    <span className="listing-info">
      <small>{p.category?.name} · {TYPE_LABELS[p.type]}</small>
      <strong>{p.title}</strong>
      <span>{p.district} · {p.area} m²</span>
    </span>
    <span className="listing-price">{priceLabel(p)}<Status value={p.status}/></span>
  </Link>;
}
