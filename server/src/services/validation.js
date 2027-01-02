import { z } from 'zod';
import { roles } from '../models/User.js';
import { PROPERTY_TYPES } from '../models/Property.js';
import { APPLICATION_STATUSES } from '../models/Application.js';
import { HttpError } from './catalogValidation.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(1).refine(s => s.isWellFormed() && !s.includes('\0') && Buffer.byteLength(s) <= 72,
  'Password must be valid text up to 72 UTF-8 bytes.');
export const credentials = z.strictObject({ email, password });
export const registration = credentials.extend({
  name: z.string().trim().normalize().min(2).max(100).regex(/^[\p{L}][\p{L}\p{M} .’'-]+$/u)
});
export const activation = z.strictObject({ token: z.string().regex(/^[\w-]{43}$/), password });
export const changeRole = z.strictObject({ role: z.enum(roles), password });
export const userPage = z.strictObject({
  page: z.string().regex(/^[1-9]\d{0,4}$/).transform(Number).default(1),
  q: z.string().trim().max(80).default('')
});
export const sessionId = z.uuidv4();
const calendarDate = z.iso.date().refine(value => value >= '1000-01-01' && value <= '9998-12-31');
const terms = z.strictObject({
  applicationId: z.string().regex(/^[a-f\d]{24}$/i),
  startDate: calendarDate,
  amountMinor: z.int().positive().max(Math.floor(Number.MAX_SAFE_INTEGER / 600))
});
export const contractInput = z.discriminatedUnion('type', [
  terms.extend({ type: z.literal('rent'), endDate: calendarDate, firstDueDate: calendarDate }),
  terms.extend({ type: z.literal('sale') })
]);
export const paymentInput = z.strictObject({
  amountMinor: z.int().positive(),
  expectedPaidMinor: z.int().nonnegative(),
  paidOn: calendarDate
});
export const applicationInput = z.strictObject({
  property: z.string().regex(/^[a-f\d]{24}$/i),
  type: z.enum(PROPERTY_TYPES),
  message: z.string().trim().min(1).max(2000)
});

const recordId = z.string().regex(/^[a-f\d]{24}$/i).toLowerCase();
const note = z.string().trim().max(1000);
export const decisionInput = z.discriminatedUnion('status', [
  z.strictObject({ status: z.enum(['under_review', 'approved']), note: note.default('') }),
  z.strictObject({ status: z.literal('rejected'), note: note.min(1) })
]);
export const applicationPage = z.strictObject({
  status: z.enum(APPLICATION_STATUSES).optional(),
  type: z.enum(PROPERTY_TYPES).optional(),
  property: recordId.optional(),
  page: z.string().regex(/^[1-9]\d{0,4}$/).transform(Number).default(1),
  limit: z.string().regex(/^([1-9]\d?|100)$/).transform(Number).default(20)
});
export const auctionInput = z.strictObject({
  property: recordId,
  startingPriceMinor: z.int().positive(),
  deadline: z.iso.datetime({ offset: true }).transform(value => new Date(value)).refine(value => value > new Date()),
  applications: z.array(recordId).min(2).max(50).refine(ids => new Set(ids).size === ids.length)
});
export const winnerInput = z.strictObject({ applicationId: recordId, note: note.default('') });

export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const field = result.error.issues[0].path[0];
    const message = field === 'password' ? 'Enter a password of up to 72 UTF-8 bytes.'
      : field === 'name' ? 'Enter a name using letters, spaces, hyphens or apostrophes.'
      : field === 'email' ? 'Enter a valid email address.'
      : field === 'note' ? 'Enter a note of up to 1000 characters. A rejection needs a reason.'
      : field === 'deadline' ? 'Choose a deadline in the future.'
      : field === 'applications' ? 'Choose between 2 and 50 different participants.'
      : field === 'message' ? 'Enter a message of up to 2000 characters.' : 'Invalid request.';
    throw new HttpError(400, message, 'INVALID_INPUT');
  }
  return result.data;
}
