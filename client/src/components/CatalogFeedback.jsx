import { APPLICATION_LABELS, STATUS_LABELS } from './catalogLabels';
export function Status({ value }) { return <span className={'status status-' + value}>{STATUS_LABELS[value] || APPLICATION_LABELS[value] || value}</span>; }
export function ErrorNotice({ error }) { return error ? <div className="notice error" role="alert">{error}</div> : null; }
export function Loading() { return <p className="empty" role="status">Loading…</p>; }
export function Pagination({ page, totalPages, onChange }) { return <div className="pagination">
  <button type="button" className="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Previous</button>
  <span>Page {page} of {Math.max(totalPages, 1)}</span>
  <button type="button" className="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next →</button>
</div>; }
