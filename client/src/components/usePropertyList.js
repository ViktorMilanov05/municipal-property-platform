import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { districtFromSearch, DISTRICTS } from './catalogLabels';
import { catalogApi } from '../api/catalogApi';
import { emptyFilters } from './PropertyFilters';
export function usePropertyList(staff = false) {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...emptyFilters, ...(staff ? {} : { q: (params.get('q') ?? '').slice(0, 100), district: districtFromSearch(params) })
  }));
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState({ items: [], total: 0, totalPages: 0 });
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    catalogApi.categories(controller.signal).then(setCategories).catch(e => { if (e.name !== 'AbortError') setCategoryError(e.message); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    catalogApi.properties({ ...applied, page, limit: 12 }, { staff, signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (page > 1 && page > result.totalPages) setPage(Math.max(1, result.totalPages));
      else setData(result);
    }).catch(e => { if (e.name !== 'AbortError') setError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [applied, page, revision, staff]);
  function changeFilters(value, submit = false) {
    setFilters(value);
    if (!submit) return;
    setApplied(value);
    setPage(1);
    if (!staff && (value.district !== applied.district || value.q !== applied.q)) {
      setParams({ ...(value.q && { q: value.q }), ...(DISTRICTS.includes(value.district) && { district: value.district }) }, { replace: true });
    }
  }
  return { filters, changeFilters, categories, data, error: error || categoryError, loading, page, setPage, reload: () => setRevision(x => x + 1) };
}
