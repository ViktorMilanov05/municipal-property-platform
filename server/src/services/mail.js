import nodemailer from 'nodemailer';
import { z } from 'zod';

const message = z.strictObject({
  to: z.email().max(254),
  subject: z.string().min(1).max(150).regex(/^[^\r\n]+$/),
  text: z.string().min(1).max(10000)
});

export function createMailer(config) {
  const smtp = nodemailer.createTransport({
    host: config.SMTP_HOST, port: config.SMTP_PORT,
    secure: config.SMTP_PORT === 465,
    requireTLS: !!config.SMTP_USER || config.NODE_ENV === 'production' && config.SMTP_HOST !== 'mailpit',
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
    disableFileAccess: true, disableUrlAccess: true,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000
  });
  return input => smtp.sendMail({ from: config.SMTP_FROM, ...message.parse(input) });
}
