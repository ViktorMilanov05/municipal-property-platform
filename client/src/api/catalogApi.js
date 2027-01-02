import { request, url } from './client.js';

export const catalogApi = {
  statistics: signal => request('/stats', { signal }),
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
  saveBlob(await catalogApi.download(propertyId, file._id, staff), file.name);
}
export function saveBlob(blob, name) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
