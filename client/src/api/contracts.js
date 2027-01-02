import { request } from './client.js';

export const contractsApi = {
  eligible: signal => request('/contracts/eligible', { signal }),
  preview: body => request('/contracts/preview', { method: 'POST', body }),
  create: body => request('/contracts', { method: 'POST', body }),
  list: signal => request('/contracts', { signal }),
  mine: signal => request('/contracts/mine', { signal }),
  details: (id, signal) => request('/contracts/' + id, { signal }),
  record: (id, paymentId, body) => request('/contracts/' + id + '/payments/' + paymentId, { method: 'PATCH', body })
};
