import { HttpError } from './catalogValidation.js';

const sofiaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' });
export const todayInSofia = (now = new Date()) => sofiaDate.format(now);

function addMonths(date, offset) {
  const [year, month, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + offset, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

export function buildSchedule({ type, startDate, endDate, firstDueDate, amountMinor }) {
  if (type === 'sale') return [{ dueDate: startDate, amountMinor }];
  if (endDate <= startDate || firstDueDate < startDate || firstDueDate > endDate ||
      firstDueDate >= addMonths(startDate, 1)) {
    throw new HttpError(400, 'Choose a later end date and a first due date within the first rental month.', 'INVALID_PERIOD');
  }
  const payments = [];
  for (let due = firstDueDate; due <= endDate; due = addMonths(firstDueDate, payments.length)) {
    if (payments.length >= 600) throw new HttpError(400, 'The schedule exceeds 600 installments.', 'INVALID_PERIOD');
    payments.push({ dueDate: due, amountMinor });
  }
  return payments;
}

export function paidMinor(payment) {
  return payment.receipts.reduce((sum, receipt) => sum + receipt.amountMinor, 0);
}

export function addReceipt(payment, input, actor) {
  const paid = paidMinor(payment);
  if (input.expectedPaidMinor !== paid || paid === payment.amountMinor) {
    throw new HttpError(409, 'This installment has changed. Reload the contract before recording a payment.', 'PAYMENT_CONFLICT');
  }
  if (input.amountMinor > payment.amountMinor - paid || input.paidOn > todayInSofia()) {
    throw new HttpError(400, 'Check the outstanding amount and payment date.', 'INVALID_PAYMENT');
  }
  payment.receipts.push({ amountMinor: input.amountMinor, paidOn: input.paidOn, recordedBy: actor });
}
