const encoder = new TextEncoder();

export const EMAIL_SETTINGS_TABLE = 'system_settings';
export const EMAIL_SETTINGS_ID = 'brevo_smtp';
export const NEWSLETTER_TABLE = 'newsletter_subscriptions';

export const BREVO_SMTP_DEFAULTS = Object.freeze({
  host: 'smtp-relay.brevo.com',
  port: 465,
  secure: true,
});

export function isValidEmail(value) {
  return typeof value === 'string'
    && value.length <= 254
    && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
}

export function bytesToBase64(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

export function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function getEncryptionKey(secret, usages) {
  if (!secret || secret.length < 32) throw new Error('Email settings encryption is not configured.');
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, usages);
}

export async function encryptSmtpPassword(password, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await getEncryptionKey(secret, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(password));
  return { password_ciphertext: bytesToBase64(new Uint8Array(ciphertext)), password_iv: bytesToBase64(iv) };
}

export async function decryptSmtpPassword(settings, secret) {
  if (!settings?.password_ciphertext || !settings?.password_iv) return null;
  const key = await getEncryptionKey(secret, ['decrypt']);
  const cleartext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(settings.password_iv) },
    key,
    base64ToBytes(settings.password_ciphertext),
  );
  return new TextDecoder().decode(cleartext);
}

export function normalizeEmailSettings(body, previous = null) {
  const username = String(body?.username || '').trim();
  const senderEmail = String(body?.sender_email || '').trim().toLowerCase();
  const notificationEmail = String(body?.notification_email || '').trim().toLowerCase();
  const senderName = String(body?.sender_name || 'Numero Ventures LTD').trim().replace(/[\r\n]/g, ' ').slice(0, 70);
  const password = typeof body?.smtp_password === 'string' ? body.smtp_password : '';

  if (!isValidEmail(username)) throw new Error('Enter the Brevo SMTP username shown in your Brevo SMTP settings.');
  if (!isValidEmail(senderEmail)) throw new Error('Enter a valid verified sender email address.');
  if (!isValidEmail(notificationEmail)) throw new Error('Enter a valid email address for contact and subscription notifications.');
  if (!senderName) throw new Error('Enter a sender name.');
  if (password && password.length > 512) throw new Error('The Brevo SMTP key is too long.');

  return {
    host: BREVO_SMTP_DEFAULTS.host,
    port: BREVO_SMTP_DEFAULTS.port,
    secure: BREVO_SMTP_DEFAULTS.secure,
    username,
    sender_email: senderEmail,
    sender_name: senderName,
    notification_email: notificationEmail,
    smtp_password: password,
    password_ciphertext: previous?.password_ciphertext || null,
    password_iv: previous?.password_iv || null,
  };
}

function safeHeader(value) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

function encodedHeader(value) {
  return `=?UTF-8?B?${bytesToBase64(encoder.encode(safeHeader(value)))}?=`;
}

export function buildSmtpMessage({ settings, recipient, subject, text, replyTo }) {
  const body = bytesToBase64(encoder.encode(String(text || '').replace(/\r?\n/g, '\r\n')))
    .match(/.{1,76}/g)?.join('\r\n') || '';
  const headers = [
    `From: ${encodedHeader(settings.sender_name)} <${settings.sender_email}>`,
    `To: <${recipient}>`,
    ...(isValidEmail(replyTo) ? [`Reply-To: <${replyTo}>`] : []),
    `Subject: ${encodedHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
    '.',
  ];
  return `${headers.join('\r\n')}\r\n`;
}
