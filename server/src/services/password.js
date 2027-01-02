import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import { adjacencyGraphs, dictionary } from '@zxcvbn-ts/language-common';
import * as english from '@zxcvbn-ts/language-en';
import { HttpError } from './catalogValidation.js';

const estimator = new ZxcvbnFactory({
  graphs: adjacencyGraphs,
  translations: english.translations,
  dictionary: { ...dictionary, ...english.dictionary,
    municipal: ['парола','паролата','администратор','община','софия','българия','municipal','properties','sofia'] }
});
const cost = 12;
const dummy = await bcrypt.hash(randomBytes(32).toString('hex'), cost);

export function checkStrength({ name, email, password }) {
  const personal = [email, email.split('@')[0], ...name.split(/\s+/)];
  if ([...password.trim()].length < 15 || estimator.check(password, personal).score < 3) {
    throw new HttpError(400, 'Use at least 15 characters. Avoid names, common words and predictable patterns.', 'WEAK_PASSWORD');
  }
}
export const hashPassword = password => bcrypt.hash(password, cost);
export async function matches(password, user) {
  const valid = await bcrypt.compare(password, user?.passwordHash ?? dummy);
  return !!user && valid;
}
