import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

const trivy = 'aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36';
const image = 'entrypact:local';
using temp = mkdtempDisposableSync(join(tmpdir(), 'entrypact-trivy-'));
const archive = join(temp.path, 'image.tar');

// Only the archive is visible to the scanner, without host credentials or a Docker socket.
execFileSync('docker', ['image', 'save', '--output', archive, image], { stdio: 'inherit' });
chmodSync(archive, 0o444);
const report = execFileSync('docker', [
  'run',
  '--rm',
  '--read-only',
  '--user',
  '65532:65532',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--tmpfs',
  '/tmp:rw,noexec,nosuid,nodev,size=3g',
  '--mount',
  `type=bind,source=${archive},target=/image.tar,readonly`,
  trivy,
  'image',
  '--input',
  '/image.tar',
  '--cache-dir',
  '/tmp/trivy',
  '--disable-telemetry',
  '--offline-scan',
  '--no-progress',
  '--timeout',
  '10m',
  '--scanners',
  'vuln,secret',
  '--image-config-scanners',
  'secret',
  '--format',
  'json',
], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });

const { Results = [] } = JSON.parse(report);
if (!Results.some(result => result.Class === 'os-pkgs')) throw new Error('Trivy did not inspect the runtime OS packages');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/trivy.json', report, { mode: 0o600 });
const vulnerabilities = Results.flatMap(result => result.Vulnerabilities ?? []);
const secrets = Results.flatMap(result => result.Secrets ?? []);
const blocking = vulnerabilities.filter(item => ['HIGH', 'CRITICAL'].includes(item.Severity));
process.stdout.write(`${image}: ${vulnerabilities.length} vulnerabilities (${blocking.length} HIGH/CRITICAL), ${secrets.length} secrets. See dist/trivy.json\n`);
for (const item of blocking) {
  process.stdout.write(`${item.Severity} ${item.VulnerabilityID} ${item.PkgName}@${item.InstalledVersion}\n`);
}
if (blocking.length || secrets.length) process.exitCode = 1;
