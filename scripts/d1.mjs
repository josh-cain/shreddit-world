#!/usr/bin/env node
// D1 helper for the cf CLI. Used by the db:* npm scripts.
//
//   node scripts/d1.mjs migrate --local|--remote   apply migrations/*.sql
//   node scripts/d1.mjs seed    --local|--remote   run every seeds/*.sql file
//
// Why a script: `cf d1` commands take the database ID (not its name), and cf
// has no `--file` option for running a SQL file. This reads the ID from
// cloudflare.config.ts so it lives in one place, and feeds seed files to
// `cf d1 raw` in batches. It runs cf through Node directly, so it behaves the
// same in PowerShell, cmd and bash.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfBin = join(root, 'node_modules', 'cf', 'bin', 'cf');

// Keep each `cf d1 raw` call well under Windows' 32K command-line limit.
const MAX_BATCH_CHARS = 20_000;

function usage(msg) {
  if (msg) console.error(`Error: ${msg}\n`);
  console.error('Usage: node scripts/d1.mjs <migrate|seed> <--local|--remote>');
  process.exit(1);
}

function databaseId() {
  const config = readFileSync(join(root, 'cloudflare.config.ts'), 'utf8');
  const match = config.match(/D1_DATABASE_ID\s*=\s*["']([0-9a-fA-F-]{32,36})["']/);
  if (!match) usage('could not find D1_DATABASE_ID in cloudflare.config.ts');
  return match[1];
}

function cf(args, { quiet = false } = {}) {
  const result = spawnSync(process.execPath, [cfBin, ...args], {
    cwd: root,
    stdio: quiet ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (quiet) process.stdout.write(result.stdout ?? '');
    process.exit(result.status ?? 1);
  }
}

/**
 * Split a SQL file into statements: a statement ends at a ";" that closes a
 * line and is outside quotes. Full-line "--" comments are dropped.
 */
function splitSql(sql) {
  const statements = [];
  let current = '';
  let quote = null;
  for (const line of sql.split(/\r?\n/)) {
    if (!quote && !current.trim() && line.trim().startsWith('--')) continue;
    current += line + '\n';
    for (const ch of line) {
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"') {
        quote = ch;
      }
    }
    if (!quote && line.trimEnd().endsWith(';')) {
      statements.push(current.trim());
      current = '';
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function batches(statements) {
  const out = [];
  let batch = '';
  for (const stmt of statements) {
    if (batch && batch.length + stmt.length + 1 > MAX_BATCH_CHARS) {
      out.push(batch);
      batch = '';
    }
    batch += (batch ? '\n' : '') + stmt;
  }
  if (batch) out.push(batch);
  return out;
}

const [command, target] = process.argv.slice(2);
if (target !== '--local' && target !== '--remote') usage('pass --local or --remote');
const local = target === '--local' ? ['--local'] : [];
const id = databaseId();

if (command === 'migrate') {
  cf(['d1', 'migrations', 'apply', id, '--dir', 'migrations', ...local]);
} else if (command === 'seed') {
  const dir = join(root, 'seeds');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const parts = batches(splitSql(readFileSync(join(dir, file), 'utf8')));
    console.log(`Seeding ${file} (${parts.length} batch${parts.length === 1 ? '' : 'es'})`);
    for (const sql of parts) {
      // `--sql=` keeps a statement that starts with "-" from being read as a flag.
      cf(['d1', 'raw', id, `--sql=${sql}`, ...local], { quiet: true });
    }
  }
  console.log('Seed complete.');
} else {
  usage(`unknown command "${command ?? ''}"`);
}
