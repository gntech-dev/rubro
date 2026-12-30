import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(resolve(root, file), 'utf8');
const docs = [
  'AGENTS.md', 'docs/PROJECT-STATE.md', 'docs/HANDOFF.md', 'docs/BACKLOG.md',
  'docs/KNOWN-ISSUES.md', 'docs/DEVELOPMENT.md',
  ...readdirSync(resolve(root, 'docs/adr')).filter(f => f.endsWith('.md')).map(f => 'docs/adr/' + f),
];

for (const file of docs) {
  const body = read(file);
  assert(body.trim(), file + ' está vacío');
  for (const [, target] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:[a-z]+:|#)/i.test(target)) continue;
    const path = resolve(root, dirname(file), target.split('#')[0]);
    assert(existsSync(path), file + ' enlaza una ruta inexistente: ' + target);
  }
}

const tasks = new Map();
for (const line of read('docs/BACKLOG.md').split('\n')) {
  if (!/^\|\s*[A-Z]+-\d+\s*\|/.test(line)) continue;
  const [, id, priority, state, scope] = line.split('|').map(c => c.trim());
  assert(!tasks.has(id), 'ID duplicado: ' + id);
  assert(/^P[0-2]$/.test(priority) && scope, 'Fila incompleta: ' + id);
  assert(['Pendiente', 'En curso', 'Bloqueada', 'Hecha'].includes(state), 'Estado incorrecto: ' + id);
  tasks.set(id, state);
}
assert(tasks.size, 'El backlog debe conservar sus tareas');
const pointers = [...read('docs/HANDOFF.md').matchAll(/^Siguiente tarea: (\S+)\s*$/gm)];
assert.equal(pointers.length, 1, 'Se requiere una única siguiente tarea');
const next = pointers[0][1];
if (next === 'NINGUNA') {
  assert([...tasks.values()].every(s => s === 'Hecha'), 'Quedan tareas abiertas');
} else {
  assert(tasks.has(next) && tasks.get(next) !== 'Hecha', 'Tarea desconocida o cerrada: ' + next);
}
console.log('Continuidad verificada.', docs.length, 'documentos,', tasks.size, 'tareas. Siguiente:', next);
