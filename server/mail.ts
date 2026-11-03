// 메일 발송 — SMTP_URL이 있으면 실제 발송(nodemailer), 없으면 개발 모드에서만 "개발용 메일함"(DB)에 저장.
import type { Db } from './db';
import { newId } from './db';
import { config } from './config';

let transport: any = null;

export function mailReady() {
  return !!config.mail.smtpUrl || !config.isProd;
}
export function mailMode(): 'smtp' | 'dev-outbox' | 'disabled' {
  if (config.mail.smtpUrl) return 'smtp';
  return config.isProd ? 'disabled' : 'dev-outbox';
}

export async function sendMail(db: Db, to: string, subject: string, text: string) {
  if (config.mail.smtpUrl) {
    if (!transport) {
      const nodemailer = (await import('nodemailer')).default;
      transport = nodemailer.createTransport(config.mail.smtpUrl);
    }
    await transport.sendMail({ from: config.mail.from, to, subject, text });
    return { delivered: 'smtp' as const };
  }
  if (config.isProd) throw new Error('메일 발송이 설정되지 않았습니다(SMTP_URL).');
  await db.run('INSERT INTO mail_outbox (id, to_addr, subject, body_text, created_at) VALUES (?, ?, ?, ?, ?)', [newId('mail_'), to, subject, text, Date.now()]);
  console.log(`\n[개발용 메일함] → ${to}\n제목: ${subject}\n${text}\n(실제로 발송되지 않았습니다. 화면: /dev/mailbox)\n`);
  return { delivered: 'dev-outbox' as const };
}
