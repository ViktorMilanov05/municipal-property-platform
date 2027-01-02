import { Router } from 'express';
import { allow } from '../middleware/security.js';
import Application from '../models/Application.js';
import Property, { PROPERTY_STATUSES, PROPERTY_TYPES } from '../models/Property.js';
import { todayInSofia } from '../services/contracts.js';

const timeZone = 'Europe/Sofia';

function reportingMonths(now) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: 'numeric' })
    .formatToParts(now);
  const year = Number(parts.find(part => part.type === 'year').value);
  const month = Number(parts.find(part => part.type === 'month').value);
  return Array.from({ length: 6 }, (_, index) =>
    new Date(Date.UTC(year, month - 6 + index, 1)).toISOString().slice(0, 7));
}

export function statsRouter(sessions) {
  const router = Router();
  router.get('/', allow(sessions.authenticate, 'admin'), async (req, res) => {
    const now = new Date();
    const months = reportingMonths(now);
    const today = todayInSofia(now);
    const periodStart = { $dateFromString: { dateString: months[0] + '-01', timezone: timeZone } };
    const [groups, submissions] = await Promise.all([
      Property.aggregate([
        { $set: { activeLeases: { $filter: {
          input: { $ifNull: ['$contracts', []] }, as: 'lease',
          cond: { $and: [
            { $eq: ['$$lease.type', 'rent'] },
            { $lte: ['$$lease.startDate', today] },
            { $gte: ['$$lease.endDate', today] }
          ] }
        } } } },
        { $group: {
          _id: { status: '$status', type: '$type' }, count: { $sum: 1 },
          monthlyRentMinor: { $sum: { $sum: '$activeLeases.amountMinor' } }
        } }
      ]),
      Application.aggregate([
        { $match: { createdAt: { $lte: now }, $expr: { $gte: ['$createdAt', periodStart] } } },
        { $group: {
          _id: { $dateToString: { date: '$createdAt', format: '%Y-%m', timezone: timeZone } },
          count: { $sum: 1 }
        } }
      ])
    ]);

    const byStatus = Object.fromEntries(PROPERTY_STATUSES.map(status => [status, 0]));
    const byType = Object.fromEntries(PROPERTY_TYPES.map(type => [type, 0]));
    let total = 0;
    for (const { _id, count } of groups) {
      total += count;
      byStatus[_id.status] = (byStatus[_id.status] ?? 0) + count;
      byType[_id.type] = (byType[_id.type] ?? 0) + count;
    }

    const counts = new Map(submissions.map(row => [row._id, row.count]));
    res.json({
      properties: { total, available: byStatus.available, byStatus, byType },
      monthlyRentMinor: groups.reduce((sum, group) => sum + (group.monthlyRentMinor ?? 0), 0),
      applicationsByMonth: months.map(month => ({ month, count: counts.get(month) ?? 0 }))
    });
  });
  return router;
}
