import { useState } from 'react';
import { assetUrl, downloadFile } from '../api/catalogApi';
import { ErrorNotice } from './CatalogFeedback';
import { priceLabel } from './catalogLabels';

export default function PropertyInfo({ property }) {
  const [error, setError] = useState('');
  return <>
    <p>{property.address}</p>
    <dl>
      <div><dt>{property.type === 'rent' ? 'Rent' : 'Sale price'}</dt><dd>{priceLabel(property)}</dd></div>
      <div><dt>Area</dt><dd>{property.area} m²</dd></div>
      <div><dt>Category</dt><dd>{property.category?.name}</dd></div>
      <div><dt>Deed number</dt><dd>{property.actNumber}</dd></div>
    </dl>
    <p>{property.description}</p>
    {property.photos.map(file => <img src={assetUrl(file)} alt={file.name} key={file._id}/>)}
    {!!property.documents.length && <><h3>Public documents</h3>
      <ErrorNotice error={error}/>
      <ul className="file-list">{property.documents.map(file => <li key={file._id}>
        <button className="text-button" onClick={() => downloadFile(property._id, file).catch(e => setError(e.message))}>
          ↓ {file.name}
        </button>
      </li>)}</ul></>}
  </>;
}
