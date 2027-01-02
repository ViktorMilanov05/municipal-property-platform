import { useEffect, useState } from 'react';

// Loads data for a key and ignores the response after the key changes. Keep `load` stable.
export function useLoaded(load, key) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setData(null);
    setError('');
    load(key, signal).then(result => { if (!signal.aborted) setData(result); })
      .catch(err => { if (!signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [load, key]);
  return { data, error, setData };
}
