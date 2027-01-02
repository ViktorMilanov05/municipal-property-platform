import Application from '../models/Application.js';
import Property from '../models/Property.js';
import { HttpError } from './catalogValidation.js';

// Auctions have their own route, because they move several applications at once.
const TRANSITIONS = { submitted: ['under_review'], under_review: ['approved', 'rejected'] };

const MESSAGES = {
  under_review: 'is now under review.',
  auction: 'has been included in an auction. We will email you the result after the deadline.',
  approved: 'has been approved. The municipality will prepare your contract.',
  rejected: 'has been rejected.'
};

export const propertyTaken = () => new HttpError(409, 'This property is no longer available.', 'PROPERTY_UNAVAILABLE');
const changed = () => new HttpError(409, 'This application has changed. Reload it and try again.', 'APPLICATION_CONFLICT');

export function refuseOwn(application, userId) {
  if (String(application.applicant?._id ?? application.applicant) === String(userId)) {
    throw new HttpError(403, 'You cannot decide on your own application.', 'OWN_APPLICATION');
  }
}

// One conditional write decides which procedure gets the property.
// The holder's ID lets a retry continue after an interrupted request.
export async function reserveProperty(propertyId, type, holder) {
  const result = await Property.updateOne({
    _id: propertyId, type,
    $or: [{ status: 'available' }, { status: 'in_procedure', reservedFor: holder }]
  }, { $set: { status: 'in_procedure', reservedFor: holder }, $inc: { __v: 1 } });
  return result.matchedCount === 1;
}

export function releaseProperty(propertyId, holder) {
  return Property.updateOne({ _id: propertyId, status: 'in_procedure', reservedFor: holder },
    { $set: { status: 'available' }, $unset: { reservedFor: 1 }, $inc: { __v: 1 } });
}

// Returns null when the application is no longer in the expected status.
export function moveApplication(id, from, to, officer, note = '') {
  return Application.findOneAndUpdate({ _id: id, status: from }, {
    $set: { status: to },
    $push: { history: { status: to, date: new Date(), officer, note } },
    $inc: { __v: 1 }
  }, { returnDocument: 'after', runValidators: true });
}

export async function decide(id, { status, note }, officer) {
  const current = await Application.findById(id).select('applicant property type status');
  if (!current) throw new HttpError(404, 'Application not found.', 'NOT_FOUND');
  refuseOwn(current, officer);
  if (!TRANSITIONS[current.status]?.includes(status)) {
    throw new HttpError(409, 'This action is not allowed for the current status.', 'INVALID_TRANSITION');
  }
  if (status === 'approved' && !await reserveProperty(current.property, current.type, current._id)) throw propertyTaken();

  const updated = await moveApplication(id, current.status, status, officer, note);
  if (!updated) {
    // A double click may have approved this same application. Keep its reservation.
    if (status === 'approved' && !await Application.exists({ _id: id, status: 'approved' })) {
      await releaseProperty(current.property, current._id);
    }
    throw changed();
  }
  // Frees a property left reserved by an interrupted approval. Otherwise matches nothing.
  if (status === 'rejected') await releaseProperty(current.property, current._id);
  return updated;
}

// The decision is already saved, so a mail failure is reported and never undoes it.
export async function notifyApplicant(sendMail, application) {
  try {
    await application.populate([{ path: 'applicant', select: 'email' }, { path: 'property', select: 'title' }]);
    const { note } = application.history.at(-1);
    await sendMail({
      to: application.applicant.email,
      subject: 'Your municipal property application',
      text: 'Your application for ' + (application.property?.title ?? 'a municipal property') + ' ' +
        MESSAGES[application.status] + (note ? '\n\nNote: ' + note : '') +
        '\n\nSign in and open My applications to see the details.'
    });
    return true;
  } catch { return false; }
}
