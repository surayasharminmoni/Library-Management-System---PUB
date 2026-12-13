import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface SessionTokenPayload {
  sub: number;
  role: 'student' | 'teacher' | 'admin';
  universityId: string;
  exp: number;
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function resolveSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (!process.env.VERCEL) {
    try {
      const secretPath = path.resolve(process.cwd(), 'data', '.session_secret');
      if (fs.existsSync(secretPath)) {
        const stored = fs.readFileSync(secretPath, 'utf8').trim();
        if (stored.length >= 32) return stored;
      }
      fs.mkdirSync(path.dirname(secretPath), { recursive: true });
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretPath, generated, { mode: 0o600 });
      return generated;
    } catch {
      // Fallback to ephemeral secret in memory
    }
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plainPassword, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function signSessionToken(
  userId: number,
  role: 'student' | 'teacher' | 'admin',
  universityId: string
): { token: string; tokenHash: string; expiresAtIso: string } {
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload: SessionTokenPayload = {
    sub: userId,
    role,
    universityId,
    exp,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const token = `${body}.${signature}`;
  return {
    token,
    tokenHash: hashOpaqueToken(token),
    expiresAtIso: new Date(exp).toISOString(),
  };
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, providedSig] = parts;
  if (!body || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (
      typeof parsed.sub !== 'number' ||
      (parsed.role !== 'student' && parsed.role !== 'teacher' && parsed.role !== 'admin') ||
      typeof parsed.universityId !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface OtpSetupTokenPayload {
  purpose: 'otp_password_setup';
  otpId: number;
  otpCloudId?: string;
  role: 'student' | 'teacher';
  universityId: string;
  exp: number;
}

const OTP_SETUP_TOKEN_TTL_MS = 1000 * 60 * 10; // 10 minutes
const OTP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateOneTimePassword(): string {
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    raw += OTP_ALPHABET[crypto.randomInt(0, OTP_ALPHABET.length)];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function normalizeOneTimePassword(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function signOtpSetupToken(
  otpId: number,
  role: 'student' | 'teacher',
  universityId: string,
  otpCloudId?: string
): { token: string; tokenHash: string; expiresAtIso: string } {
  const exp = Date.now() + OTP_SETUP_TOKEN_TTL_MS;
  const payload: OtpSetupTokenPayload = {
    purpose: 'otp_password_setup',
    otpId,
    otpCloudId,
    role,
    universityId,
    exp,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`otp:${body}`)
    .digest('base64url');
  const token = `${body}.${signature}`;
  return {
    token,
    tokenHash: hashOpaqueToken(token),
    expiresAtIso: new Date(exp).toISOString(),
  };
}

export function verifyOtpSetupToken(token: string): OtpSetupTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, providedSig] = parts;
  if (!body || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`otp:${body}`)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as OtpSetupTokenPayload;
    if (
      parsed.purpose !== 'otp_password_setup' ||
      typeof parsed.otpId !== 'number' ||
      !Number.isInteger(parsed.otpId) ||
      parsed.otpId <= 0 ||
      (parsed.role !== 'student' && parsed.role !== 'teacher') ||
      typeof parsed.universityId !== 'string' ||
      parsed.universityId.length === 0 ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeDownloadFilename(rawName: string): string {
  const base = path.basename(rawName).replace(/[\r\n"\\/:*?<>|]+/g, '_').trim();
  return base.length > 0 ? base.slice(0, 140) : 'document.pdf';
}

export function resolveSafeUploadPath(uploadsDir: string, storedFileName: string): string | null {
  const baseDir = path.resolve(uploadsDir);
  const safeName = path.basename(storedFileName);
  if (!safeName || safeName !== storedFileName) {
    return null;
  }
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}
