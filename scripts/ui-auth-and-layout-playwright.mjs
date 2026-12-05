// Playwright UI verification:
// 1. First-run Create Company -> forced Owner PIN setup + recovery code
// 2. Existing staff -> PIN lock screen on every reload (in-memory token only)
// 3. Existing profile without staff -> forced Owner PIN setup (non-dismissible)
// 4. Branding ("JS Billbook", no "by DiceCodes", no "Free forever", no "Update to v")
// 5. Settings layout at 1280x720 and 1366x768 (no sidebar overlap on tabs)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const ARTIFACT_DIR = process.env.ARTIFACT_DIR || os.tmpdir();

function startInstance(homeDir, ksDir, port) {
  fs.mkdirSync(path.join(homeDir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(homeDir, 'data', 'port.txt'), String(port), 'utf8');
  return spawn(process.execPath, ['server.js'], {
    cwd: path.resolve('.'),
    env: { ...process.env, FGSB_HOME: homeDir, FGSB_KEYSTORE_DIR: ksDir },
    stdio: 'pipe',
  });
}

async function waitUp(base, retries = 40) {
  for (let i = 0; i < retries; i += 1) {
    try {
      const r = await fetch(`${base}/api/staff/status`);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${base} failed to start`);
}

const home1 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-pw1-'));
const ks1 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-pw1-ks-'));
const home2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-pw2-'));
const ks2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fgsb-pw2-ks-'));
const port1 = 47800 + Math.floor(Math.random() * 40);
const port2 = port1 + 45;
const base1 = `http://127.0.0.1:${port1}`;
const base2 = `http://127.0.0.1:${port2}`;

// Pre-seed home2 with an existing business profile and NO staff files
fs.mkdirSync(path.join(home2, 'data'), { recursive: true });
fs.writeFileSync(path.join(home2, 'data', 'profile.json'), JSON.stringify({ businessName: 'Existing Shop', country: 'India', state: 'Maharashtra' }));

const proc1 = startInstance(home1, ks1, port1);
const proc2 = startInstance(home2, ks2, port2);
let browser;

try {
  await Promise.all([waitUp(base1), waitUp(base2)]);
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
  }

  // Scenario A: Fresh install -> Create Company -> Forced Owner PIN -> Recovery Code -> App -> Reload -> PIN Lock -> Settings Layout
  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx1.newPage();
  await page.goto(base1, { waitUntil: 'networkidle' });

  // 1. Start screen -> Create Company
  await page.getByRole('button', { name: /Create Company/i }).click();
  await page.locator('input[required]').first().fill('JS Demo Store');
  await page.getByRole('button', { name: /Create Company/i }).click();

  // 2. Forced Owner PIN Setup before any app screen is reachable
  await page.locator('[data-testid="setup-owner-pin"]').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('[data-testid="setup-owner-pin"]').fill('4321');
  await page.locator('[data-testid="setup-owner-pin-confirm"]').fill('4321');
  await page.locator('[data-testid="setup-owner-submit"]').click();

  // 3. Recovery code displayed
  const recText = await page.locator('[data-testid="owner-recovery-code"]').textContent();
  assert.match(recText?.trim() || '', /^REC-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'playwright-first-run-recovery.png') });
  await page.locator('[data-testid="recovery-saved-continue"]').click();

  // 4. Inside app: verify JS Billbook branding & no upstream/DiceCodes/Free forever
  await page.locator('.sidebar-title').waitFor({ state: 'visible', timeout: 10000 });
  const sidebarText = await page.locator('.sidebar').textContent();
  assert.ok(sidebarText.includes('JS Billbook'), 'Sidebar must show JS Billbook');
  assert.ok(!sidebarText.includes('by DiceCodes'), 'Sidebar must not show by DiceCodes');
  assert.ok(!sidebarText.includes('Free forever'), 'Sidebar must not show Free forever');
  assert.ok(!sidebarText.includes('Update to v'), 'Sidebar must not show upstream update banner');

  // 5. Reload -> MUST show PIN lock screen (no auto-login)
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-testid="lock-pin-input"]').waitFor({ state: 'visible', timeout: 10000 });
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'playwright-lock-screen.png') });
  await page.locator('[data-testid="lock-pin-input"]').fill('4321');
  await page.locator('[data-testid="lock-pin-submit"]').click();
  await page.locator('.sidebar-title').waitFor({ state: 'visible', timeout: 10000 });

  // 6. Settings layout at 1280x720 and 1366x768 (no sidebar overlap)
  await page.locator('.sidebar').getByText('Settings').click();
  await page.locator('.settings-jumpnav').waitFor({ state: 'visible', timeout: 10000 });

  for (const vp of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(200);
    const sbBox = await page.locator('.sidebar').boundingBox();
    const navBox = await page.locator('.settings-jumpnav').boundingBox();
    const firstTabBox = await page.locator('.settings-jumpnav a').first().boundingBox();
    assert.ok(sbBox && navBox && firstTabBox, `Bounding boxes missing at ${vp.width}x${vp.height}`);
    assert.ok(firstTabBox.x >= sbBox.x + sbBox.width - 1, `Settings tab (${firstTabBox.x}) overlaps sidebar right (${sbBox.x + sbBox.width}) at ${vp.width}x${vp.height}`);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `playwright-settings-${vp.width}x${vp.height}.png`) });
  }
  await ctx1.close();

  // Scenario B: Existing profile with NO staff -> MUST force Owner PIN setup immediately
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page2 = await ctx2.newPage();
  await page2.goto(base2, { waitUntil: 'networkidle' });
  await page2.locator('[data-testid="setup-owner-pin"]').waitFor({ state: 'visible', timeout: 10000 });
  await ctx2.close();

  console.log('ui-auth-and-layout-playwright: PASS');
} finally {
  await browser?.close().catch(() => {});
  proc1.kill();
  proc2.kill();
  setTimeout(() => {
    for (const d of [home1, ks1, home2, ks2]) {
      try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }, 400);
}
