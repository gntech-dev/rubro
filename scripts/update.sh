#!/usr/bin/env bash
# Run in a separate process even if accidentally sourced over SSH.
if [[ ${BASH_SOURCE[0]} != "$0" ]]; then
  bash "${BASH_SOURCE[0]}" "$@"
  return $?
fi
main() {
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$PWD
phase=preparación
backup=
trap 'rc=$?; if ((rc)); then echo "Fallo en $phase (código $rc). Respaldo verificado: ${backup:-ninguno}. Revisa el error antes de reintentar." >&2; fi' EXIT
fail() { echo "$*" >&2; exit 1; }
[[ $# == 0 || ( $# == 1 && $1 == --check ) ]] || fail 'Uso: ./scripts/update.sh [--check]'
exec 9>"$(git rev-parse --git-path rubro-update.lock)"
flock -n 9 || fail 'Ya hay una actualización activa.'
[[ $(git branch --show-current) == main ]] || fail 'Se requiere main.'
dirty=$(git status --porcelain)
[[ -z $dirty ]] || fail 'Hay cambios locales. Revisa git status.'
old=$(git rev-parse HEAD)
git fetch origin main
target=$(git rev-parse FETCH_HEAD)
echo "Versión local $old → destino $target"
git merge-base --is-ancestor "$old" "$target" || fail 'Historial divergente. Revisa main.'
phase='detección de Compose'
id=$(docker ps -q --filter label=com.docker.compose.service=postgres --filter "label=com.docker.compose.project.working_dir=$root")
[[ -n $id && $id != *$'\n'* ]] || fail 'Se requiere un único PostgreSQL activo en este directorio.'
project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$id")
files=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$id")
echo "Compose $project · $files"
args=(-p "$project")
IFS=, read -ra paths <<< "$files"
[[ ${paths[0]} == "$root/docker-compose.prod.yml" ]] || fail 'Se requiere docker-compose.prod.yml como base.'
for path in "${paths[@]}"; do
  [[ -f $path ]] || fail "Falta $path"
  args+=(-f "$path")
done
compose() { docker compose "${args[@]}" "$@"; }
pg() { compose exec -T postgres "$@"; }
history() {
  pg sh -ec 'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT created_at,hash FROM drizzle.__drizzle_migrations ORDER BY id"'
}
plan() {
  local rows
  rows=$(history)
  python3 - "$target" "$rows" <<'PY'
import hashlib, json, subprocess, sys
def read(path):
    return subprocess.check_output(['git','show',sys.argv[1]+':packages/database/drizzle/'+path])
entries = json.loads(read('meta/_journal.json'))['entries']
applied = sys.argv[2].splitlines()
expected = [str(e['when'])+'|'+hashlib.sha256(read(e['tag']+'.sql')).hexdigest() for e in entries]
if not applied or applied != expected[:len(applied)]:
    sys.exit('Historial de migraciones incompatible. Revisa la base y la versión.')
for entry in entries[len(applied):]:
    print(entry['tag']+'.sql')
PY
}
phase='comparación de migraciones'
pending=$(plan)
if [[ -n $pending ]]; then
  printf 'Migración de BD requerida: SÍ\n%s\n' "$pending"
else
  echo 'Migración de BD requerida: NO'
fi
[[ ${1:-} != --check ]] || exit 0
phase='actualización del código'
git merge --ff-only "$target"
compose config --quiet
phase=compilación
compose build api web worker
phase=respaldo
dir="$HOME/backups/rubro"
mkdir -p "$dir"
tmp=$(mktemp "$dir/pre-${old:0:8}-XXXXXXXX.dump.partial")
echo "Preparando $tmp"
pg sh -ec 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' >"$tmp"
pg pg_restore --exit-on-error --file=/dev/null <"$tmp"
mv "$tmp" "${tmp%.partial}"
backup=${tmp%.partial}
echo "Respaldo verificado $backup"
phase=migración
if [[ -n $pending ]]; then
  compose run --rm --no-deps -T api pnpm --filter @rubro/database db:migrate
fi
remaining=$(plan)
[[ -z $remaining ]] || fail "Siguen pendientes $remaining"
phase=despliegue
compose up -d --no-deps api web worker
phase='salud de servicios'
healthy() {
  compose exec -T api node -e '
    fetch("http://127.0.0.1:3001/health",{signal:AbortSignal.timeout(4000)})
      .then(r=>r.json()).then(h=>{
        if(h.status!=="ok" || h.database?.mode!=="postgresql" || !h.database.connected) process.exit(1)
      }).catch(()=>process.exit(1))' &&
  compose exec -T web node -e '
    fetch("http://127.0.0.1:3000/",{signal:AbortSignal.timeout(4000)})
      .then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
}
ready=false
for i in {1..20}; do
  if healthy; then ready=true; break; fi
  sleep 3
done
compose ps -a
[[ $ready == true ]] || fail 'Revisa la API, su conexión a PostgreSQL y la web.'
worker_state() {
  docker inspect -f '{{.Id}} {{.State.Running}} {{.RestartCount}}' "$(compose ps -q worker)"
}
state=$(worker_state)
sleep 10
[[ $state == *' true '* && $(worker_state) == "$state" ]] || fail 'El worker se detuvo o reinició.'
echo "Actualización completada $target · BD al día · API y web disponibles · worker estable 10 s"
}
main "$@"
