// Standalone demo shell. Person 1 should own the final app shell and protected navigation.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import PropertyList from './pages/PropertyList';
import PropertyForm from './pages/PropertyForm';
import CategoryManagement from './pages/CategoryManagement';
import DemoPublicCatalog from './pages/DemoPublicCatalog';
import './catalog.css';
function App() {
  return <BrowserRouter><div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark" aria-hidden="true">M</div><div><strong>Municipal Properties</strong></div></div>
      <nav aria-label="Navigation"><span className="nav-section">Staff</span><NavLink to="/staff/properties">Properties</NavLink><NavLink to="/staff/categories">Categories</NavLink><span className="nav-section">Public</span><NavLink to="/catalog">Public Catalog</NavLink></nav>
    </aside>
    <main className="main"><Routes>
      <Route path="/staff/properties" element={<PropertyList/>}/>
      <Route path="/staff/properties/new" element={<PropertyForm key="new"/>}/>
      <Route path="/staff/properties/:id" element={<PropertyForm/>}/>
      <Route path="/staff/categories" element={<CategoryManagement/>}/>
      <Route path="/catalog" element={<DemoPublicCatalog/>}/>
      <Route path="*" element={<Navigate to="/staff/properties" replace/>}/>
    </Routes></main>
  </div></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
