import { request } from './client.js';
import { saveBlob } from './catalogApi.js';

export const citizenApi = {
  watchlist: signal => request('/watchlist', { signal }),
  save: id => request('/watchlist/' + id, { method: 'POST' }),
  unsave: id => request('/watchlist/' + id, { method: 'DELETE' }),
  applications: signal => request('/applications/mine', { signal }),
  apply: body => request('/applications', { method: 'POST', body }),
  attach: (id, file) => {
    const body = new FormData();
    body.append('file', file);
    return request('/applications/' + id + '/documents', { method: 'POST', body });
  },
  download: async (id, file) => saveBlob(await request('/applications/' + id + '/documents/' + file._id, { blob: true }), file.name)
};
