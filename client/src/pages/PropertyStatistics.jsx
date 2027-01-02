import { useEffect, useState } from 'react';
import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { catalogApi } from '../api/catalogApi';
import { ErrorNotice, Loading } from '../components/CatalogFeedback';
import { STATUS_LABELS, TYPE_LABELS } from '../components/catalogLabels';
import './propertyStatistics.css';

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function breakdown(counts, labels) {
  return Object.entries(counts).map(([key, count]) => ({ name: labels[key] ?? key, count }));
}

function Breakdown({ title, data }) {
  return <section className="panel stats-breakdown">
    <h2>{title}</h2>
    <div aria-hidden="true">
      <ResponsiveContainer width="100%" height={data.length * 38 + 12}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 54 }} accessibilityLayer={false}>
          <XAxis type="number" hide domain={[0, max => Math.max(1, max)]} />
          <YAxis type="category" dataKey="name" width={98} tick={{ fontSize: 13, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
          <Bar dataKey="count" fill="var(--primary)" barSize={14} radius={[0, 3, 3, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fill="var(--text)" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
    <dl className="stats-sr-only">
      {data.map(({ name, count }) => <div key={name}><dt>{name}</dt><dd>{count}</dd></div>)}
    </dl>
  </section>;
}

export default function PropertyStatistics() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError('');
    catalogApi.statistics(signal)
      .then(data => { if (!signal.aborted) setStats(data); })
      .catch(err => { if (!signal.aborted) setError(err.message); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  const properties = stats?.properties;
  const submissions = stats?.applicationsByMonth.map(({ month, count }) => ({
    name: monthFormat.format(new Date(month + '-01T00:00:00Z')), count
  }));

  return <>
    <header className="page-heading">
      <h1>Statistics</h1>
      <button className="secondary" disabled={loading} onClick={() => setRefresh(value => value + 1)}>
        {loading ? 'Updating…' : error ? 'Try again' : 'Refresh'}
      </button>
    </header>
    <ErrorNotice error={error} />
    {loading && !stats && <Loading />}
    {stats && !error && <div className="stats-grid" aria-busy={loading}>
      <section className="panel stats-metric">
        <h2>Total properties</h2>
        <strong>{properties.total}</strong>
        <small>Includes archived properties</small>
      </section>
      <section className="panel stats-metric">
        <h2>Available properties</h2>
        <strong>{properties.available}</strong>
        <small>{properties.total ? 'Open for applications' : 'The catalog is empty'}</small>
      </section>
      <section className="panel stats-metric">
        <h2>Applications this month</h2>
        <strong>{submissions.at(-1).count}</strong>
        <small>{submissions.at(-1).name} · Sofia time</small>
      </section>
      <section className="panel stats-metric">
        <h2>Monthly rent</h2>
        <strong>{(stats.monthlyRentMinor / 100).toLocaleString('en-IE', { style: 'currency', currency: 'EUR' })}</strong>
        <small>Active rental contracts</small>
      </section>
      <Breakdown title="By property status" data={breakdown(properties.byStatus, STATUS_LABELS)} />
      <Breakdown title="By listing type" data={breakdown(properties.byType, TYPE_LABELS)} />
      <Breakdown title="Applications by month" data={submissions} />
    </div>}
  </>;
}
