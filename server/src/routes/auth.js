import { Router } from 'express';
import User, { publicUser } from '../models/User.js';
import { allow, limit } from '../middleware/security.js';
import { HttpError } from '../services/catalogValidation.js';
import { activation, credentials, parse, registration, sessionId } from '../services/validation.js';
import { checkStrength, hashPassword, matches } from '../services/password.js';
import { digest, randomToken } from '../services/sessions.js';

const invalid = () => new HttpError(401, 'Incorrect credentials or unverified email.', 'INVALID_CREDENTIALS');

export function authRouter(sessions, sendMail, origin) {
  const router = Router();
  const signedIn = allow(sessions.authenticate);
  const byEmail = req => digest(req.body.email);
  const validate = schema => (req, res, next) => {
    req.body = parse(schema, req.body);
    next();
  };

  router.post('/register', limit(10, 15), validate(registration), limit(3, 15, { keyGenerator: byEmail }), async (req, res) => {
    const { email, name, password } = req.body;
    checkStrength(req.body);
    const passwordHash = await hashPassword(password);
    const token = randomToken();
    const verificationHash = digest(token);
    const pendingUntil = new Date(Date.now() + 30 * 60_000);
    // Re-registering replaces only a pending signup. A verified account is never modified.
    try {
      await User.findOneAndUpdate({ email, verified: false }, { $set: {
        email, name, passwordHash, role: 'citizen', verificationHash, pendingUntil
      } }, { upsert: true, runValidators: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return res.status(202).end();
    }
    try {
      await sendMail({ to: email, subject: 'Confirm your Municipal Properties account',
        text: 'Open this link within 30 minutes and enter your chosen password:\n' + origin +
          '/verify#' + token + '\n\nIf you did not sign up, ignore this email.' });
    } catch {
      throw new HttpError(503, 'Email service unavailable. Please register again later.', 'MAIL_UNAVAILABLE');
    }
    res.status(202).end();
  });

  router.post('/verify', limit(12, 15), validate(activation),
    limit(5, 15, { keyGenerator: req => digest(req.body.token) }), verifyAccount);

  async function verifyAccount(req, res) {
    const { token, password } = req.body;
    const filter = { verificationHash: digest(token), verified: false, pendingUntil: { $gt: new Date() } };
    const pending = await User.findOne(filter).select('+passwordHash');
    if (!await matches(password, pending)) throw invalid();
    const user = await User.findOneAndUpdate({ ...filter, _id: pending.id, pendingUntil: { $gt: new Date() } },
      { $set: { verified: true }, $unset: { verificationHash: 1, pendingUntil: 1 } }, { returnDocument: 'after' });
    if (!user) throw invalid();
    res.json(await sessions.login(res, user));
  }

  router.post('/login', limit(25, 15), validate(credentials),
    limit(5, 15, { keyGenerator: byEmail, skipSuccessfulRequests: true }), async (req, res) => {
      const user = await User.findOne({ email: req.body.email, verified: true }).select('+passwordHash');
      if (!await matches(req.body.password, user)) throw invalid();
      res.json(await sessions.login(res, user));
    });

  router.post('/refresh', limit(30), async (req, res) => res.json(await sessions.refresh(req, res)));
  router.post('/logout', async (req, res) => {
    await sessions.logout(req, res);
    res.sendStatus(204);
  });
  router.get('/me', signedIn, (req, res) => res.json(publicUser(req.user)));
  router.get('/sessions', signedIn, async (req, res) => res.json(await sessions.list(req)));
  router.post('/revoke', signedIn, async (req, res) => {
    await sessions.revokeAll(req, res);
    res.sendStatus(204);
  });
  router.delete('/sessions/:id', signedIn, async (req, res) => {
    await sessions.revoke(req, res, parse(sessionId, req.params.id));
    res.sendStatus(204);
  });
  return router;
}
