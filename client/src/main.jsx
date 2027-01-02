import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes, Link, useLocation } from 'react-router-dom';
import { subscribe, currentUser, restore, signOut } from './api/client';
import PropertyList from './pages/PropertyList';
import PropertyForm from './pages/PropertyForm';
import CategoryManagement from './pages/CategoryManagement';
import DemoPublicCatalog from './pages/DemoPublicCatalog';
import Home from './pages/Home';
import PropertyDetails from './pages/PropertyDetails';
import Favourites from './pages/Favourites';
import MyApplications from './pages/MyApplications';
import Access from './pages/Access';
import Brand from './components/Brand';
import Users from './pages/Users';
import Sessions from './pages/Sessions';
import { Contracts, ContractDetails, NewContract } from './pages/Contracts';
import { ApplicationQueue, ApplicationReview } from './pages/Applications';
import { Auctions, AuctionDetails, NewAuction } from './pages/Auctions';
import { ErrorNotice, Loading } from './components/CatalogFeedback';
import './catalog.css';
import './portal.css';

const PropertyStatistics = React.lazy(() => import('./pages/PropertyStatistics'));

function Workspace({ user, staff, admin }) {
  const [error, setError] = useState('');
  return <div className="app-shell">
    <header className="masthead">
      <Brand/>
      {user && <nav aria-label="Navigation">
        <NavLink to="/catalog">Catalog</NavLink>
        {user.role === 'citizen' && <>
          <NavLink to="/favourites">Favourites</NavLink>
          <NavLink to="/applications"><span>My applications</span><span>Applications</span></NavLink>
          <NavLink to="/contracts"><span>My contracts</span><span>Contracts</span></NavLink></>}
        {staff && <>
          <NavLink to="/staff/properties">Properties</NavLink>
          <NavLink to="/staff/categories">Categories</NavLink>
          <NavLink to="/staff/applications">Applications</NavLink>
          <NavLink to="/staff/auctions">Auctions</NavLink>
          <NavLink to="/staff/contracts">Contracts</NavLink></>}
        {admin && <>
          <NavLink to="/admin/users">Users</NavLink>
          <NavLink to="/admin/statistics">Statistics</NavLink>
        </>}
        <NavLink to="/sessions"><span>Active sessions</span><span>Sessions</span></NavLink>
      </nav>}
      <div className="identity">{user ? <>
        <div><strong>{user.name}</strong><span>{user.role}</span></div>
        <button className="secondary" onClick={() => signOut().catch(e => setError(e.message))}>Sign out</button>
      </> : <Link className="button" to="/login">Sign in</Link>}</div>
    </header>
    <main className="main">
      <ErrorNotice error={error}/>
      <Routes>
        {staff && <>
          <Route path="/staff/properties" element={<PropertyList/>}/>
          <Route path="/staff/properties/new" element={<PropertyForm key="new"/>}/>
          <Route path="/staff/properties/:id" element={<PropertyForm/>}/>
          <Route path="/staff/categories" element={<CategoryManagement/>}/>
          <Route path="/staff/applications" element={<ApplicationQueue/>}/>
          <Route path="/staff/applications/:id" element={<ApplicationReview/>}/>
          <Route path="/staff/auctions" element={<Auctions/>}/>
          <Route path="/staff/auctions/new" element={<NewAuction/>}/>
          <Route path="/staff/auctions/:id" element={<AuctionDetails/>}/>
          <Route path="/staff/contracts" element={<Contracts staff/>}/>
          <Route path="/staff/contracts/new" element={<NewContract/>}/>
          <Route path="/staff/contracts/:id" element={<ContractDetails staff/>}/>
        </>}
        {admin && <>
          <Route path="/admin/users" element={<Users user={user}/>}/>
          <Route path="/admin/statistics" element={<React.Suspense fallback={<Loading/>}><PropertyStatistics/></React.Suspense>}/>
        </>}
        {user?.role === 'citizen' && <>
          <Route path="/favourites" element={<Favourites/>}/>
          <Route path="/applications" element={<MyApplications/>}/>
          <Route path="/contracts" element={<Contracts/>}/>
          <Route path="/contracts/:id" element={<ContractDetails/>}/>
        </>}
        {user && <Route path="/sessions" element={<Sessions/>}/>}
        <Route path="/" element={<Home/>}/>
        <Route path="/properties/:id" element={<PropertyDetails user={user}/>}/>
        <Route path="/catalog" element={<DemoPublicCatalog/>}/>
        <Route path="*" element={<Navigate to={user ? '/catalog' : '/login'} replace/>}/>
      </Routes>
    </main>
  </div>;
}

function App() {
  const user = useSyncExternalStore(subscribe, currentUser);
  const { state } = useLocation();
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    restore().catch(() => {}).finally(() => setLoading(false));
  }, []);
  if (loading) return <Loading/>;
  const admin = user?.role === 'admin';
  const staff = admin || user?.role === 'staff';
  const home = admin ? '/admin/users' : staff ? '/staff/properties' : '/catalog';
  return <Routes>
    {staff && <Route path="/" element={<Navigate to={home} replace/>}/>}
    {['login', 'register', 'verify'].map(mode =>
      <Route path={'/' + mode} key={mode} element={user ? <Navigate to={state?.from ?? home} replace/> : <Access mode={mode}/>}/>)}
    <Route path="*" element={<Workspace key={user?.id} user={user} staff={staff} admin={admin}/>}/>
  </Routes>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter><App/></BrowserRouter></React.StrictMode>);
