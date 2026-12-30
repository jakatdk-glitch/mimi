// Выпуск новой версии Mimi:
//   npm run release -- 0.3.0              поднять версию, собрать, опубликовать
//   npm run release -- 0.3.0 --no-publish только собрать установщик и latest.json
//
// Что нового — берётся из раздела «## 0.3.0» в CHANGELOG.md.
// Ключ подписи обновлений лежит вне репозитория: ~/.tauri/mimi.key
// (или в переменной окружения TAURI_SIGNING_PRIVATE_KEY).

import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RELEASES_REPO = 'jakatdk-glitch/mimi-releases';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const version = args.find((a) => !a.startsWith('--'));
const publish = !args.includes('--no-publish');

function fail(msg) {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}

function run(cmd, env) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
}

const read = (p) => readFileSync(join(root, p), 'utf8');
const readTrim = (absPath) => readFileSync(absPath, 'utf8').trim();
const write = (p, s) => writeFileSync(join(root, p), s);

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) fail('укажите версию: npm run release -- 0.3.0');

// --- что нового ---
const changelog = read('CHANGELOG.md');
const section = changelog.match(new RegExp(`^## ${version.replace(/\./g, '\\.')}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
const notes = section?.[1].trim();
if (!notes) fail(`в CHANGELOG.md нет раздела «## ${version}»`);

// --- ключ подписи ---
const keyPath = join(homedir(), '.tauri', 'mimi.key');
const signEnv = {
  TAURI_SIGNING_PRIVATE_KEY: process.env.TAURI_SIGNING_PRIVATE_KEY ?? (existsSync(keyPath) ? readTrim(keyPath) : fail(`нет ключа подписи ${keyPath}`)),
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? '',
};

if (publish) {
  // версию мог уже поднять прогон с --no-publish — это не мешает
  const versionFiles = ['package.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock', 'THIRD_PARTY_NOTICES.md'];
  const dirty = execSync('git status --porcelain', { cwd: root })
    .toString()
    .split('\n')
    .map((l) => l.slice(3).trim())
    .filter((f) => f && !versionFiles.includes(f));
  if (dirty.length) fail(`сначала закоммитьте изменения: ${dirty.join(', ')}`);
  if (execSync(`git tag -l v${version}`, { cwd: root }).toString().trim()) fail(`тег v${version} уже есть`);
}

// --- версия в трёх местах ---
const pkg = JSON.parse(read('package.json'));
pkg.version = version;
write('package.json', JSON.stringify(pkg, null, 2) + '\n');

const conf = JSON.parse(read('src-tauri/tauri.conf.json'));
conf.version = version;
write('src-tauri/tauri.conf.json', JSON.stringify(conf, null, 2) + '\n');

write('src-tauri/Cargo.toml', read('src-tauri/Cargo.toml').replace(/^version = ".*"$/m, `version = "${version}"`));

// --- сборка ---
// лицензии библиотек кладутся в установщик — пересобрать список, вдруг менялись зависимости
run('node scripts/notices.mjs');
run('npx tauri build', signEnv);

const exeName = `${conf.productName}_${version}_x64-setup.exe`;
const nsisDir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const exe = join(nsisDir, exeName);
if (!existsSync(exe) || !existsSync(`${exe}.sig`)) fail(`не найден ${exe} или его .sig`);

const platform = {
  signature: readTrim(`${exe}.sig`),
  url: `https://github.com/${RELEASES_REPO}/releases/download/v${version}/${exeName}`,
};
const latest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: { 'windows-x86_64': platform, 'windows-x86_64-nsis': platform },
};
const outDir = join(root, 'release');
mkdirSync(outDir, { recursive: true });
const latestPath = join(outDir, 'latest.json');
writeFileSync(latestPath, JSON.stringify(latest, null, 2) + '\n');
console.log(`\n✓ Собрано: ${exe}\n✓ ${latestPath}`);

if (!publish) process.exit(0);

// --- публикация ---
const notesPath = join(outDir, 'notes.md');
writeFileSync(notesPath, notes + '\n');
run('git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock THIRD_PARTY_NOTICES.md');
run(`git commit -m "Mimi ${version}"`);
run(`git tag -a v${version} -m "Mimi ${version}"`);
run('git push --follow-tags');
run(`gh release create v${version} --repo ${RELEASES_REPO} --title "Mimi ${version}" --notes-file "${notesPath}" "${exe}" "${latestPath}"`);
console.log(`\n✓ Опубликовано: https://github.com/${RELEASES_REPO}/releases/tag/v${version}`);
