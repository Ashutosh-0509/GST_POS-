// Windows DPAPI Keystore (stores DB encryption key & session HMAC secret OUTSIDE data/)
// Uses Windows ProtectedData (CurrentUser) via PowerShell when on win32;
// falls back to user-home 0600 keystore on non-Windows or if DPAPI is unavailable.

import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

function keystoreDir() {
  if (process.env.FGSB_KEYSTORE_DIR) return process.env.FGSB_KEYSTORE_DIR;
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, 'FreeGSTBilling');
  }
  return path.join(os.homedir(), '.fgsb-keystore');
}

function protectWithDpapi(plainText) {
  if (process.platform !== 'win32') return null;
  try {
    const b64 = Buffer.from(plainText, 'utf8').toString('base64');
    const ps = [
      'Add-Type -AssemblyName System.Security;',
      `$b = [Convert]::FromBase64String('${b64}');`,
      '$p = [System.Security.Cryptography.ProtectedData]::Protect($b, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);',
      '[Convert]::ToBase64String($p)',
    ].join(' ');
    return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      encoding: 'utf8',
      timeout: 5000,
    }).trim();
  } catch {
    return null;
  }
}

function unprotectWithDpapi(protectedB64) {
  if (process.platform !== 'win32') return null;
  try {
    const ps = [
      'Add-Type -AssemblyName System.Security;',
      `$p = [Convert]::FromBase64String('${protectedB64.trim()}');`,
      '$b = [System.Security.Cryptography.ProtectedData]::Unprotect($p, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);',
      '[System.Text.Encoding]::UTF8.GetString($b)',
    ].join(' ');
    return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      encoding: 'utf8',
      timeout: 5000,
    }).trim();
  } catch {
    return null;
  }
}

export function loadOrCreateSecrets(legacyDataDir = '') {
  const dir = keystoreDir();
  fs.mkdirSync(dir, { recursive: true });
  const dpapiFile = path.join(dir, 'secrets.dpapi');
  const fallbackFile = path.join(dir, 'secrets.key');

  if (fs.existsSync(dpapiFile)) {
    const raw = fs.readFileSync(dpapiFile, 'utf8').trim();
    const plain = unprotectWithDpapi(raw);
    if (plain) {
      try {
        const parsed = JSON.parse(plain);
        if (parsed.dbKey && parsed.sessionSecret) return { ...parsed, storage: 'dpapi' };
      } catch { /* re-create */ }
    }
  }

  if (fs.existsSync(fallbackFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(fallbackFile, 'utf8'));
      if (parsed.dbKey && parsed.sessionSecret) return { ...parsed, storage: 'user-home-0600' };
    } catch { /* re-create */ }
  }

  // Migrate legacy data/.dbkey if present, then remove plaintext file from data/
  let dbKey = process.env.FGSB_DB_KEY || '';
  if (!dbKey && legacyDataDir) {
    const legacyKeyFile = path.join(legacyDataDir, '.dbkey');
    if (fs.existsSync(legacyKeyFile)) {
      dbKey = fs.readFileSync(legacyKeyFile, 'utf8').trim();
      try { fs.unlinkSync(legacyKeyFile); } catch { /* ignore */ }
    }
  }
  if (!dbKey) dbKey = crypto.randomBytes(32).toString('hex');
  const sessionSecret = process.env.FGSB_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  const payload = JSON.stringify({ dbKey, sessionSecret });

  const dpapiProtected = protectWithDpapi(payload);
  if (dpapiProtected) {
    fs.writeFileSync(dpapiFile, dpapiProtected, { encoding: 'utf8', mode: 0o600 });
    return { dbKey, sessionSecret, storage: 'dpapi' };
  }

  fs.writeFileSync(fallbackFile, payload, { encoding: 'utf8', mode: 0o600 });
  return { dbKey, sessionSecret, storage: 'user-home-0600' };
}

export function saveDbKeyToKeystore(newDbKey, sessionSecretOverride = '') {
  const dir = keystoreDir();
  fs.mkdirSync(dir, { recursive: true });
  const existing = loadOrCreateSecrets();
  const payload = JSON.stringify({
    dbKey: String(newDbKey || '').trim(),
    sessionSecret: sessionSecretOverride || existing.sessionSecret || crypto.randomBytes(32).toString('hex'),
  });
  const dpapiFile = path.join(dir, 'secrets.dpapi');
  const fallbackFile = path.join(dir, 'secrets.key');
  const dpapiProtected = protectWithDpapi(payload);
  if (dpapiProtected) {
    fs.writeFileSync(dpapiFile, dpapiProtected, { encoding: 'utf8', mode: 0o600 });
    return 'dpapi';
  }
  fs.writeFileSync(fallbackFile, payload, { encoding: 'utf8', mode: 0o600 });
  return 'user-home-0600';
}
