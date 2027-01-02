import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { citizenApi } from '../api/citizenApi';
import { ErrorNotice, Loading } from '../components/CatalogFeedback';
import PropertyLink from '../components/PropertyLink';

export default function Favourites() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    citizenApi.watchlist(controller.signal).then(setItems)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  async function remove(id) {
    setError('');
    try {
      await citizenApi.unsave(id);
      setItems(previous => previous.filter(p => p._id !== id));
    } catch (e) { setError(e.message); }
  }
  return <>
    <header className="page-heading"><h1>Favourites</h1></header>
    <ErrorNotice error={error}/>
    {!items && !error && <Loading/>}
    {items?.length === 0 && <p className="empty">You have no saved properties. <Link to="/catalog">Browse the catalog</Link></p>}
    {!!items?.length && <ul className="saved-list">{items.map(p => <li key={p._id}>
      <PropertyLink property={p}/>
      <button className="secondary" aria-label={'Remove ' + p.title} onClick={() => remove(p._id)}>Remove</button>
    </li>)}</ul>}
  </>;
}
