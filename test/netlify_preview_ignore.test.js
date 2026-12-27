// La vista previa de un PR no debe impedir que la unión se publique en producción.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/netlify_ignore.sh', import.meta.url));

test('la unión se publica aunque su vista previa ya se construyera; los datos solos no', () => {
  const dir = mkdtempSync(join(tmpdir(), 'radar-ignore-'));
  try {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' }).trim();
    const put = (name, text, message) => { writeFileSync(join(dir, name), text); git('add', '-A'); git('commit', '-qm', message); return git('rev-parse', 'HEAD'); };
    const status = (cached, commit) => spawnSync('bash', [script], { cwd: dir, env: { ...process.env, CACHED_COMMIT_REF: cached, COMMIT_REF: commit } }).status;
    git('init', '-q', '-b', 'main');
    mkdirSync(join(dir, 'public/data'), { recursive: true });
    put('app.js', 'v1', 'base');
    git('checkout', '-qb', 'cambio');
    const preview = put('app.js', 'v2', 'código');
    git('checkout', '-q', 'main');
    const data = put('public/data/a.json', '1', 'datos');
    git('merge', '-q', '--no-ff', '-m', 'unión', 'cambio');
    const merge = git('rev-parse', 'HEAD');
    const later = put('public/data/a.json', '2', 'datos');
    assert.equal(status(preview, merge), 1, 'la unión se publica');
    assert.equal(status(data, merge), 1, 'la unión se publica sin vista previa');
    assert.equal(status(merge, later), 0, 'un commit de solo datos no se construye');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
