// Adapt this module to the shared API client from person 1, or configure a JWT getter.
let config = {
  baseUrl: import.meta.env.VITE_API_URL || '/api',
  getToken: () => null
};
export function configureCatalogApi(options) { config = { ...config, ...options }; }

function url(path, query = {}) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== '' && value !== undefined && value !== null));
  return config.baseUrl.replace(/\/$/, '') + path + (params.size ? '?' + params : '');
}
function headers(body) {
  const result = {};
  const token = config.getToken();
  if (token) result.Authorization = 'Bearer ' + token;
  if (body !== undefined && !(body instanceof FormData)) result['Content-Type'] = 'application/json';
  return result;
}
async function request(path, { method = 'GET', body, query, signal, blob = false } = {}) {
  let response;
  try {
    response = await fetch(url(path, query), {
      method, headers: headers(body), signal,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot connect to the server. Make sure it is running.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message || data?.message || 'Request failed (' + response.status + ').');
  }
  if (response.status === 204) return null;
  return blob ? response.blob() : response.json();
}
export const catalogApi = {
  categories: signal => request('/categories', { signal }),
  createCategory: body => request('/categories', { method: 'POST', body }),
  updateCategory: (id, body) => request('/categories/' + id, { method: 'PATCH', body }),
  deleteCategory: id => request('/categories/' + id, { method: 'DELETE' }),
  properties: (query = {}, { staff = false, signal } = {}) => request('/properties', { query: { ...query, ...(staff ? { scope: 'staff' } : {}) }, signal }),
  property: (id, { staff = false, signal } = {}) => request('/properties/' + id, { query: staff ? { scope: 'staff' } : {}, signal }),
  createProperty: body => request('/properties', { method: 'POST', body }),
  updateProperty: (id, body) => request('/properties/' + id, { method: 'PATCH', body }),
  archiveProperty: id => request('/properties/' + id, { method: 'DELETE' }),
  upload: (id, kind, file) => {
    const body = new FormData();
    body.append('file', file);
    return request('/properties/' + id + '/' + kind, { method: 'POST', body });
  },
  download: (propertyId, fileId, staff = false) => request('/properties/' + propertyId + '/files/' + fileId, { query: staff ? { scope: 'staff' } : {}, blob: true })
};
export function assetUrl(file) {
  return url(file.url.replace(/^\/api/, ''));
}
export async function downloadFile(propertyId, file, staff = false) {
  const blob = await catalogApi.download(propertyId, file._id, staff);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = file.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
