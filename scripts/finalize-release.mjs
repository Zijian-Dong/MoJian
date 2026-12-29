import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Build artifacts can inherit a Low integrity label from their workspace (some
// sandboxes do this), which makes an installer launched from there run at Low
// integrity and silently lose its registry/shortcut writes. Detect that case and
// promote the release tree to Medium. A normal tree has no explicit label (Medium
// is the Windows default), so leave it untouched instead of requiring permission
// to rewrite every ACL.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(root, 'release');

if (process.platform !== 'win32') {
  process.exit(0);
}
if (!fs.existsSync(releaseDir)) {
  console.error(`[finalize-release] release directory not found: ${releaseDir}`);
  process.exit(1);
}

function scanLabels() {
  const scan = spawnSync('icacls.exe', [releaseDir, '/T', '/C'], { encoding: 'utf8' });
  if (scan.error) {
    console.error('[finalize-release] failed to invoke icacls:', scan.error.message);
    process.exit(1);
  }
  const output = `${scan.stdout ?? ''}\n${scan.stderr ?? ''}`;
  if (scan.status !== 0) {
    console.error(`[finalize-release] icacls could not inspect the release tree (exit ${scan.status}).`);
    console.error(output.trim());
    process.exit(scan.status ?? 1);
  }
  return /Low Mandatory Level/i.test(output);
}

if (!scanLabels()) {
  console.log('[finalize-release] release tree has no Low integrity labels; nothing to relabel.');
  process.exit(0);
}

const result = spawnSync(
  'icacls.exe',
  [releaseDir, '/setintegritylevel', '(OI)(CI)Medium', '/T', '/C', '/Q'],
  { stdio: 'inherit' },
);
if (result.error) {
  console.error('[finalize-release] failed to invoke icacls:', result.error.message);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`[finalize-release] icacls exited with code ${result.status}`);
  process.exit(result.status ?? 1);
}
if (scanLabels()) {
  console.error('[finalize-release] some release files are still marked Low integrity.');
  process.exit(1);
}
console.log('[finalize-release] release files labeled Medium integrity.');
