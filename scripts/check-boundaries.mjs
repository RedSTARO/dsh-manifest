// Node 24, offline. Inspect checkout text, never import a plugin or run a package script.
// Usage: node dsh-manifest/scripts/check-boundaries.mjs [workspace]
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { basename, dirname, join, posix, resolve } from 'node:path';

const manifest = resolve(import.meta.dirname, '..');
const workspace = basename(dirname(manifest)) === '.repo' ? resolve(manifest, '../..') : dirname(manifest);
const code = /\.[cm]?[jt]sx?$/i;
const testFile = /(?:^|\/)(?:tests?|__tests__|fixtures?)(?:\/|$)|\.(?:test|spec|fixture)\./;
const buildFile = /\.(?:sh|ps1|py|cmd|bat)$|(?:^|\/)(?:package-lock\.json|pnpm-(?:workspace|lock)\.yaml|tsconfig[^/]*\.json|yarn\.lock)$/;
const slash = value => value.replaceAll('\\', '/');
const outside = path => /^(?:\.\.(?:\/|$)|\/|[a-z]:\/)/i.test(path);
const relative = path => /^\.{1,2}(?:\/|$)/.test(path);
const bare = spec => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
const read = path => readFileSync(path, 'utf8');

function pathOut(file, raw) {
  const spec = slash(raw).replace(/^file:/, '');
  if (/^(?:\/|[a-z]:\/)/i.test(spec)) return true;
  return spec.includes('..') && outside(posix.join(posix.dirname(file), spec));
}

// This manifest uses flat project elements, not includes or inherited groups.
function projects(xml) {
  const result = [];
  for (const tag of xml.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<project\s+([^>]+)>/g)) {
    const attrs = Object.fromEntries([...tag[1].matchAll(/([\w-]+)\s*=\s*(['"])(.*?)\2/g)].map(m => [m[1], m[3]]));
    if (!attrs.groups?.split(/[,\s]+/).includes('plugins')) continue;
    const dir = attrs.path ?? attrs.name;
    if (!attrs.name || !dir || !dir.split('/').every(part => /^[\w-][\w.-]*$/.test(part)) ||
        result.some(p => p.dir === dir || p.name === attrs.name || dir.startsWith(`${p.dir}/`) ||
          p.dir.startsWith(`${dir}/`))) throw Error('invalid project');
    result.push({ name: attrs.name, dir });
  }
  if (!result.length) throw Error('empty group');
  return result;
}

function inventory(root, report, files = new Set(), prefix = '') {
  for (const item of readdirSync(join(root, prefix), { withFileTypes: true })) {
    if (item.name.startsWith('.') || ['node_modules', 'coverage', '__pycache__'].includes(item.name)) continue;
    const file = prefix + item.name;
    if (item.isSymbolicLink()) report(file, 'symlink: package sources must be ordinary files');
    else if (item.isDirectory()) inventory(root, report, files, `${file}/`);
    else if (item.isFile()) files.add(file);
  }
  return files;
}

function inspectProject(project, workspaceRoot, report) {
  const root = join(workspaceRoot, project.dir);
  if (realpathSync(root) !== root) throw Error('linked checkout');
  const files = inventory(root, report);
  const load = file => read(join(root, file));
  const manifests = ['package.json', 'plugin/package.json'].filter(file => files.has(file))
    .map(file => ({ file, pkg: JSON.parse(load(file)) }));
  const bundles = manifests.filter(({ pkg }) => pkg.dsh?.bundle?.patch);
  if (bundles.length !== 1) throw Error('expected one bundle');
  const [{ file, pkg }] = bundles;
  if (typeof pkg.name !== 'string' || !pkg.name) throw Error('missing package name');
  const prefix = file.slice(0, -'package.json'.length);
  const patchFile = prefix + posix.normalize(slash(pkg.dsh.bundle.patch));
  if (!/\.(?:ya?ml|json)$/i.test(patchFile)) throw Error('unsupported patch');
  // Only read files from the inventory, never follow a manifest's paths out of the package.
  const patch = files.has(patchFile) ? parsePatch(load(patchFile)) : [];
  if (!patch.some(field => field.key === 'name')) report(file, 'patch: missing bundle rows or unsupported syntax');
  return { ...project, report, files, load, manifests, pkg, file, prefix, patchFile, patch };
}

// Cordis block patches: only direct children of insert own top-level ids. Nested
// preset ids belong to a different scope. Never evaluate !!js expressions.
function parsePatch(text) {
  const fields = [];
  let insertDepth, inserting = false;
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const content = line.replace(/(?:^|\s)#.*$/, '');
    if (/^-/.test(content)) { inserting = false; insertDepth = undefined; }
    if (/^(?:-\s+|\s+)insert\s*:/.test(content)) inserting = true;
    if (inserting && /^\s+-\s+/.test(content)) insertDepth ??= content.search(/\S/);
    const rowDepth = content.search(/\S/) - (content.trimStart().startsWith('-') ? 0 : 2);
    const inserted = inserting && (rowDepth === insertDepth || /insert\s*:\s*\[/.test(content));
    for (const m of content.matchAll(/(?:^\s*(?:-\s*)?|[{,]\s*)['"]?(id|name|path)['"]?\s*:\s*['"]?([^\s'",}\]]+)/g)) {
      fields.push({ key: m[1], value: m[2], line: i + 1, inserted });
    }
  }
  return fields;
}

function* strings(value, keys = false) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (keys && !Array.isArray(value)) yield key;
      yield* strings(item, keys);
    }
  }
}

function checkManifests(p, foreign) {
  for (const { file, pkg } of p.manifests) {
    // DSH falls back to checking every DSH peer when engines.dsh is absent.
    // Build/test dependencies and the actual Node engine are independent.
    if (pkg.dsh?.bundle) {
      if (Object.hasOwn(pkg.engines ?? {}, 'dsh')) p.report(file, 'compat: omit engines.dsh');
      for (const [name, range] of Object.entries(pkg.peerDependencies ?? {})) {
        if (/^@deepseek-ai\/dsh(?:-|$)/.test(name) && range !== '*') {
          p.report(file, `compat: ${name} peer must not gate DSH versions`);
        }
      }
    }
    for (const key of ['dependencies', 'optionalDependencies', 'devDependencies', 'peerDependencies',
      'bundledDependencies', 'bundleDependencies', 'overrides', 'resolutions', 'imports', 'workspaces', 'pnpm', 'files']) {
      for (const spec of strings(pkg[key], true)) {
        const target = spec.replace(/^(?:file:|link:|portal:|npm:|workspace:)/, '');
        const repo = /(?:github:|\/)([\w-]+)(?:\.git)?(?:#.*)?$/.exec(target);
        if (foreign(target) || pathOut('package.json', target) || /^workspace:[*^~]/.test(spec) ||
          (repo && !target.startsWith('@') && foreign(repo[1]))) {
          p.report(file, `dependency: external plugin or workspace in ${key}`);
        }
      }
    }
    for (const spec of strings([pkg.dsh?.client?.inject, pkg.dsh?.client?.external], true)) {
      if (foreign(spec) || pathOut('package.json', spec)) p.report(file, 'client: foreign module declaration');
    }
    for (const command of strings(pkg.scripts)) scriptPaths(file, command, p, foreign);
  }
}

function scriptPaths(file, text, p, foreign) {
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (/^\s*#/.test(line)) continue;
    for (const word of line.split(/[\s'"`()=,;|&]+/)) {
      const target = word.replace(/^(?:file:|link:|portal:|npm:|workspace:)/, '');
      if (foreign(target) || (relative(slash(target)) && pathOut(file, target))) {
        p.report(file, 'script: cross-repository reference', i + 1);
      }
    }
  }
}

// JS/TS lexical check, not a grep over prose: skip comments, distinguish strings
// from code and regexes, and record only literal module / file references. Dynamic
// code and computed specifiers still require review and isolated package tests.
const syntax = new RegExp([
  /\/\/[^\n]*|\/\*[\s\S]*?\*\//,
  /"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'|`(?:\\[\s\S]|[^`\\])*`/,
  /(?<=[=(,:[!;]|=>|\breturn)\s*\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/,
].map(token => token.source).join('|'), 'g');
const unescape = s => s.replace(/\\(?:x([\da-f]{2})|u([\da-f]{4})|([\s\S]))/gi,
  (_, x, u, c) => c ?? String.fromCharCode(parseInt(x ?? u, 16)));
const importSite = /\b(?:from|import|(?:import|require|require\.resolve|import\.meta\.resolve|createRequire\([^)]*\)(?:\.resolve)?)\s*\()\s*$/;
const fileSite = /\b(?:readFile(?:Sync)?|writeFile(?:Sync)?|copyFile(?:Sync)?|createReadStream|resolve|join|URL)\s*\([^;\n]*$/;
const configSite = /(?:\b(?:entryId|pluginId|bundleId|id|name|plugin|bundle|entry|channel|kind)\s*[:=]+|\b(?:\w*config\w*|\w*plugin\w*|\w*bundle\w*|setEnabled|edit|get|set|inject)\s*\([^;]*|\b(?:const|let|var)\s+\w*(?:plugin|bundle|entry|target|id|namespace)\w*\s*=)\s*$/i;

// Namespaces and private fields implicated in previous regressions. The owner
// may implement its own protocol. Test data may deliberately simulate any of it.
const privateValues = [
  ['dsh-plugin-subscriptions', /^(?:~(?:account|pool|speed):|(?:\/?api\/)?subscriptions-(?:auth|api-keys)\.|dsh[.:]subscriptions[.:]|(?:AccountPreferencesAdapter|AntigravityAdapter|selectedOptions|streamAccount)$)/],
  ['dsh-remote-web-control', /^(?:__DSH_REMOTE_WEB__|remote-web-control\.directoryPicker|\/?remote-web-control\/control|local-remote-web-control\/(?:access|instance))$/],
  ['dsh-chat-run', /^(?:\/?api\/local-chat-run\/idle|x-dsh-chat-(?:session|terminal))$/i],
  ['dsh-host-browser', /^\/?api\/local-host-browser$/],
  ['dsh-system-monitor', /^\/?api\/local-system-monitor$/],
  ['dsh-memory', /^(?:\/?api\/)?dsh-memory\.workspace$/],
  ['dsh-session-messenger', /^dsh-session-messenger$/],
];
const privateCode = [
  ['dsh-plugin-subscriptions', /\b(?:AccountPreferencesAdapter|AntigravityAdapter|streamAccount|llm\s*\??\.\s*adapters|adapter\s*\??\.\s*selectedOptions|options\s*\??\.\s*adapter)\b/],
  ['dsh-remote-web-control', /\b__DSH_REMOTE_WEB__\b/],
  ['dsh-session-messenger', /\bsource\s*\??\.\s*(?:channel|recipientSessionId|delivery|inReplyTo)\b/],
];

function scanSource(file, p, foreign, otherId) {
  const text = p.load(file);
  const runtime = !testFile.test(file);
  const refs = [];
  let cursor = 0, clean = '', context = '', line = 1;
  const count = s => s.split('\n').length - 1;
  for (const m of text.matchAll(syntax)) {
    const before = text.slice(cursor, m.index);
    clean += before;
    context = (context + before).slice(-160);
    line += count(before);
    const raw = m[0];
    if (/^['"`]/.test(raw)) {
      const literal = unescape(raw.slice(1, -1));
      const spec = slash(literal.split('${')[0]);
      const module = importSite.test(context);
      const after = m.index + raw.length;
      const url = /\bnew\s+URL\s*\(\s*$/.test(context) && /^\s*,\s*import\.meta\.url\b/.test(text.slice(after, after + 60));
      const fileCall = fileSite.test(context);
      const sibling = spec.includes('/') && spec.split('/').some(foreign);
      // Paths in non-module calls can also be OS paths (/proc, /sys) or test
      // fixtures. Only reject absolute paths naming a sibling in those contexts.
      const localPath = (sibling || fileCall) && relative(spec);
      if (((module || fileCall) && foreign(spec)) ||
          ((module || localPath || (fileCall && sibling)) && pathOut(file, spec))) {
        p.report(file, 'import: foreign plugin or escaping path', line);
      } else if ((module || url) && spec && !literal.includes('${')) {
        refs.push({ spec, line, url });
      }
      if (runtime) {
        if (privateValues.some(([owner, re]) => owner !== p.name && re.test(spec))) p.report(file, 'private: sibling protocol', line);
        if (p.name !== 'dsh-plugin-subscriptions' && spec === 'adapters' && /\bllm\s*(?:\?\.)?\s*\[\s*$/.test(context)) {
          p.report(file, 'private: sibling internal field', line);
        }
        if (/\b(?:writeFile|appendFile|createWriteStream)(?:Sync)?\s*\([^;]*$/.test(context) &&
            /(?:^|\/)cordis\.patch\.ya?ml$/.test(spec)) p.report(file, 'config: writes a shared Cordis patch', line);
        if (!module && configSite.test(context) && (otherId(spec) || foreign(spec))) p.report(file, 'config: foreign plugin identity', line);
      }
    } else if (runtime && p.name !== 'dsh-plugin-subscriptions' && !/^\/[/\*]/.test(raw) && /~(?:account|pool|speed):/.test(raw)) {
      p.report(file, 'private: parsing subscription routing ids', line);
    }
    const lines = count(raw);
    const fragment = (/^\/[/\*]/.test(raw) ? ' ' : '""') + '\n'.repeat(lines);
    clean += fragment;
    context = (context + fragment).slice(-160);
    line += lines;
    cursor = m.index + raw.length;
  }
  clean += text.slice(cursor);
  if (runtime) {
    for (const [owner, re] of privateCode) {
      const hit = owner !== p.name && re.exec(clean);
      if (hit) p.report(file, 'private: sibling internal field', count(clean.slice(0, hit.index)) + 1);
    }
  }
  return refs;
}

// Check the files allowlist separately from checkout presence. A linked install
// can accidentally work when a tarball is missing a transitive module or asset.
function checkPublication(p, graph) {
  const { pkg, prefix } = p;
  const paths = [...p.files].filter(f => f.startsWith(prefix)).map(f => f.slice(prefix.length));
  const match = (path, glob) => posix.matchesGlob(path, glob) || path.startsWith(glob.replace(/\/$/, '') + '/');
  function packed(path) {
    if (!pkg.files || path === 'package.json') return true;
    let included = false;
    for (const rule of pkg.files) {
      if (match(path, rule.replace(/^!?\.\//, '').replace(/^!/, ''))) included = !rule.startsWith('!');
    }
    return included;
  }
  const entry = new Map();
  function asset(raw, from = p.file, line, client = false) {
    const path = posix.normalize(slash(raw));
    if (outside(path) || !p.files.has(prefix + path)) p.report(from, 'publish: missing or escaping target', line);
    else if (!packed(path)) p.report(from, 'publish: target omitted from files', line);
    else if (/\.[cm]?js$/.test(path)) entry.set(prefix + path, client);
  }
  for (const field of [pkg.main, pkg.module, pkg.types, pkg.icon, pkg.dsh.bundle.patch]) if (field) asset(field);
  const exports = Object.keys(pkg.exports ?? {}).some(k => k.startsWith('.')) ? pkg.exports : { '.': pkg.exports ?? pkg.main };
  const exposes = name => Object.keys(exports).some(key => exports[key] && posix.matchesGlob(`.${name.slice(pkg.name.length)}`, key));
  if (pkg.dsh.client && !exports['./client']) p.report(p.file, 'publish: missing client export');
  for (const { key, value, line } of p.patch) {
    if (key !== 'name' && key !== 'path') continue;
    if (relative(value)) {
      asset(posix.join(posix.dirname(p.patchFile.slice(prefix.length)), value), p.patchFile, line);
    } else if (key === 'name' && bare(value) === pkg.name && !exposes(value)) {
      p.report(p.patchFile, 'publish: patch references unexported module', line);
    }
  }
  for (const [name, target] of Object.entries(exports)) {
    for (const spec of strings(target)) {
      if (pkg.exports && !spec.startsWith('./')) p.report(p.file, 'export: expected package-relative target');
      if (spec.includes('*')) {
        const matches = paths.filter(path => match(path, spec.slice(2)));
        if (!matches.length) p.report(p.file, 'publish: empty export pattern');
        for (const path of matches) asset(path);
      } else asset(spec, p.file, undefined, name === './client');
    }
  }
  const deps = { ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies };
  // Map iteration visits newly discovered modules, once each (cycles included).
  for (const [file, client] of entry) {
    for (const { spec, line, url } of graph.get(file) ?? []) {
      if (relative(spec) || url) {
        const target = posix.join(posix.dirname(file.slice(prefix.length)), spec.split(/[?#]/)[0]);
        if (!url || !spec.endsWith('/')) asset(target, file, line, client);
      } else if (bare(spec) === pkg.name) {
        if (!exposes(spec)) p.report(file, 'publish: self-reference to unexported module', line);
      } else if (!isBuiltin(spec) && !spec.startsWith('@deepseek-ai/') &&
          !Object.hasOwn(deps, bare(spec)) && !Object.hasOwn(pkg.imports ?? {}, spec) &&
          !(client && (['react', 'react-dom'].includes(bare(spec)) || pkg.dsh.client?.external?.includes(spec)))) {
        p.report(file, 'publish: undeclared runtime import', line);
      }
    }
  }
}

export function checkBoundaries(root = workspace, xml = join(manifest, 'default.xml')) {
  const issues = new Set(), bundles = [];
  const list = projects(read(xml));
  for (const project of list) {
    const report = (file, message, line) => issues.add(`${project.dir}/${file}${line ? `:${line}` : ''}: ${message}`);
    try { bundles.push(inspectProject(project, realpathSync(root), report)); }
    catch { report('package.json', 'manifest: missing checkout, invalid package or ambiguous bundle'); }
  }
  const owners = new Map(), ids = new Map();
  for (const p of bundles) {
    for (const alias of [p.name, posix.basename(p.dir), ...p.manifests.map(m => m.pkg.name)].filter(Boolean)) {
      if (owners.has(alias) && owners.get(alias) !== p) p.report(p.file, 'manifest: duplicate package identity');
      owners.set(alias, p);
    }
    for (const row of p.patch) if (row.key === 'id' && row.inserted) {
      if (ids.has(row.value) && ids.get(row.value) !== p) p.report(p.patchFile, 'patch: duplicate row id', row.line);
      ids.set(row.value, p);
    }
  }
  for (const p of bundles) {
    const otherId = id => ids.has(id) && ids.get(id) !== p;
    const foreign = value => {
      const name = bare(value).replace(/(?!^)@[^/]*$/, '');
      return owners.has(name) ? owners.get(name) !== p : name.startsWith('@local/');
    };
    try {
      checkManifests(p, foreign);
      for (const { key, value, line } of p.patch) {
        if (key === 'id' ? otherId(value) : (foreign(value) || pathOut(p.patchFile, value))) {
          p.report(p.patchFile, 'patch: foreign row, package or path', line);
        }
      }
      const graph = new Map();
      for (const file of p.files) {
        if (code.test(file)) graph.set(file, scanSource(file, p, foreign, otherId));
        else if (buildFile.test(file)) {
          scriptPaths(file, p.load(file), p, foreign);
        }
      }
      checkPublication(p, graph);
    } catch { p.report(p.file, 'check: invalid manifest, source or file pattern'); }
  }
  return { projects: list.length, issues: [...issues].sort() };
}

if (import.meta.main) {
  try {
    const { projects, issues } = checkBoundaries(process.argv[2]);
    for (const issue of issues) console.error(issue);
    console.log(`Checked ${projects} plugin projects: ${issues.length} boundary issue(s).`);
    if (issues.length) process.exitCode = 1;
  } catch {
    console.error('Cannot read a valid plugins group from default.xml.');
    process.exitCode = 1;
  }
}
