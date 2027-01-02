import { request } from './client.js';

export const reviewApi = {
  applications: (query, signal) => request('/applications', { query, signal }),
  application: (id, signal) => request('/applications/' + id, { signal }),
  decide: (id, body) => request('/applications/' + id + '/status', { method: 'PATCH', body }),
  auctions: signal => request('/auctions', { signal }),
  auction: (id, signal) => request('/auctions/' + id, { signal }),
  createAuction: body => request('/auctions', { method: 'POST', body }),
  recordWinner: (id, body) => request('/auctions/' + id + '/winner', { method: 'PATCH', body })
};
