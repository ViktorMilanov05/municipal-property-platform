import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { catalogApi } from '../api/catalogApi';
import { ErrorNotice, Loading } from '../components/CatalogFeedback';
import { DISTRICTS } from '../components/catalogLabels';
import PropertyLink from '../components/PropertyLink';

export default function Home() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    catalogApi.properties({ status: 'available', limit: 6 }, { signal: controller.signal })
      .then(data => setItems(data.items)).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  function search(event) {
    event.preventDefault();
    const query = [...new FormData(event.currentTarget)].filter(([, value]) => value.trim());
    navigate('/catalog?' + new URLSearchParams(query));
  }
  return <>
    <header className="home-intro">
      <h1>Find municipal property in Sofia</h1>
      <p className="muted">Browse every public listing, save the ones you like and apply online.</p>
    </header>
    <form className="home-search" role="search" onSubmit={search}>
      <label>Search<input type="search" name="q" maxLength={100} placeholder="Address, property or deed number"/></label>
      <label>District<select name="district" defaultValue="">
        <option value="">All districts</option>
        {DISTRICTS.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <button>Search</button>
    </form>
    <section aria-labelledby="latest">
      <div className="page-heading"><h2 id="latest">Latest available properties</h2><Link to="/catalog">View all</Link></div>
      <ErrorNotice error={error}/>
      {!items && !error && <Loading/>}
      {items?.length === 0 && <p className="empty">No properties are available right now.</p>}
      {items?.map(p => <PropertyLink property={p} key={p._id}/>)}
    </section>
  </>;
}
