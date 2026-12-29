import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// End-to-end installer test. It intentionally installs into a custom folder
// under the workspace. When that workspace is Low-labeled (some sandboxes do
// this), it proves that the installer promotes the installed tree to Medium
// integrity. On an ordinary folder the files are already implicitly Medium.
// In both cases the installer must register an uninstaller, create shortcuts
// and be able to cleanly uninstall.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const installer = path.join(root, 'release', `Mojian-${pkg.version}-x64.exe`);
const installDir = path.join(root, '.e2e', 'installer-test');
const desktopLink = path.join(process.env.USERPROFILE, 'Desktop', '墨笺.lnk');
const startMenuLink = path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', '墨笺.lnk');
const uninstallReg = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\57f35f78-99ca-573d-b94a-bef4f34405f5';
const appReg = 'HKCU\\Software\\57f35f78-99ca-573d-b94a-bef4f34405f5';

assert.ok(fs.existsSync(installer), `Installer not found: ${installer}`);
assert.ok(!fs.existsSync(installDir), `Test install directory already exists: ${installDir}`);
assert.ok(!fs.existsSync(desktopLink) && !fs.existsSync(startMenuLink), 'A real 墨笺 shortcut already exists; refusing to touch it');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const regExists = (key) => spawnSync('reg.exe', ['query', key], { stdio: 'ignore' }).status === 0;
const cleanupComplete = () =>
  !fs.existsSync(installDir) &&
  !regExists(uninstallReg) &&
  !regExists(appReg) &&
  !fs.existsSync(desktopLink) &&
  !fs.existsSync(startMenuLink);

let installed = false;
try {
  console.log('[installer] installer:', installer);
  console.log('[installer] custom target:', installDir);
  const install = spawnSync(installer, ['/S', `/D=${installDir}`], { timeout: 120000, windowsHide: true });
  console.log('[installer] install exit:', install.status);
  assert.equal(install.status, 0);
  installed = true;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (fs.existsSync(path.join(installDir, 'Uninstall Mojian.exe')) && regExists(uninstallReg) && fs.existsSync(desktopLink) && fs.existsSync(startMenuLink)) break;
    await sleep(500);
  }
  assert.ok(fs.existsSync(path.join(installDir, 'Mojian.exe')), 'app executable should be installed');
  assert.ok(fs.existsSync(path.join(installDir, 'Uninstall Mojian.exe')), 'uninstaller should be installed');
  assert.ok(regExists(uninstallReg), 'uninstaller should be registered in Windows Settings');
  assert.ok(regExists(appReg), 'install location registry key should exist');
  assert.ok(fs.existsSync(desktopLink), 'desktop shortcut should be created');
  assert.ok(fs.existsSync(startMenuLink), 'Start Menu shortcut should be created');

  const labelChecks = [
    ['install dir', installDir],
    ['app exe', path.join(installDir, 'Mojian.exe')],
    ['uninstaller', path.join(installDir, 'Uninstall Mojian.exe')],
  ];
  for (const [label, target] of labelChecks) {
    const acl = spawnSync('icacls.exe', [target], { encoding: 'utf8', windowsHide: true });
    assert.doesNotMatch(acl.stdout, /Low Mandatory Level/i, `${label} should not be Low integrity`);
    // A normal folder on this machine may not grant WRITE_OWNER, so icacls cannot
    // add an explicit label and the file simply keeps Windows' implicit Medium
    // integrity. Only an explicitly non-Medium label is a failure.
    if (/Mandatory Label/i.test(acl.stdout)) {
      assert.match(acl.stdout, /Medium Mandatory Level/i, `${label} should be Medium integrity: ${acl.stdout}`);
    }
  }
  console.log('[installer] files, integrity labels (no Low), uninstall registry and shortcuts verified.');

  const uninstaller = path.join(installDir, 'Uninstall Mojian.exe');
  const uninstall = spawnSync(uninstaller, ['/currentuser', '/S'], { timeout: 60000, windowsHide: true });
  console.log('[installer] uninstall launch exit:', uninstall.status);
  assert.equal(uninstall.status, 0);
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (cleanupComplete()) break;
    await sleep(500);
  }
  assert.ok(cleanupComplete(), 'uninstall should remove the custom install directory, registry entries and shortcuts');
  installed = false;
  console.log('[installer] uninstaller removed the custom directory, registry entries and shortcuts.');
} finally {
  if (installed) {
    const uninstaller = path.join(installDir, 'Uninstall Mojian.exe');
    if (fs.existsSync(uninstaller)) {
      spawnSync(uninstaller, ['/currentuser', '/S'], { timeout: 60000, windowsHide: true });
      for (let attempt = 0; attempt < 40 && !cleanupComplete(); attempt += 1) await sleep(500);
    }
  }
}
