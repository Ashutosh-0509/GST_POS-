// Server-only PIN hashing using Node's built-in scrypt + timingSafeEqual.
import crypto from 'crypto';

export function hashSecret(secret) {
  const clean = String(secret || '').trim();
  if (!clean) throw new Error('Secret cannot be empty');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function hashPin(pin) {
  const clean = String(pin || '').trim();
  if (!/^\d{4,8}$/.test(clean)) throw new Error('PIN must be 4 to 8 digits');
  return hashSecret(clean);
}

export function verifyPinHash(pin, stored) {
  const clean = String(pin || '').trim();
  if (!clean || !stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const actual = crypto.scryptSync(clean, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

let activeSessionSecret = process.env.FGSB_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export function setSessionSecret(secret) {
  if (secret && typeof secret === 'string') activeSessionSecret = secret;
}

export function issueSessionToken(staff, ttlMs = SESSION_TTL_MS) {
  if (!staff?.id) return '';
  const now = Date.now();
  const payload = Buffer.from(JSON.stringify({
    id: staff.id,
    role: staff.role,
    name: staff.name,
    iat: now,
    exp: now + ttlMs,
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', activeSessionSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, now = Date.now()) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', activeSessionSecret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!claims.exp || now > claims.exp) return null;
    return claims;
  } catch {
    return null;
  }
}
