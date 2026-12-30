# Desarrollo y validación reproducible

## Retomar una tarea

Lee [AGENTS.md](../AGENTS.md) y el [relevo](HANDOFF.md). Desde un clon con remoto `origin`, comprueba los cambios locales, la rama base y los [PR abiertos](https://github.com/gntech-dev/rubro/pulls).

```bash
git status --short --branch
git fetch origin main
git log -1 --oneline origin/main
git log --oneline 9c2570f..origin/main
```

El último comando requiere historial desde el PR #41. Si el clon es superficial, consulta el historial en GitHub. Cuando la rama de la tarea no exista y el árbol esté limpio, crea una rama desde `origin/main` con el nombre correspondiente a la tarea.

## Compilar y probar

Usa Node.js 22 y pnpm 9.15.0 para reproducir [CI](../.github/workflows/ci.yml). Ejecuta estos comandos desde la raíz en una terminal de desarrollo sin variables de producción.

```bash
node --version
pnpm --version
node scripts/check-continuity.mjs
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
```

La suite habitual omite las pruebas condicionadas a PostgreSQL. Una compilación web satisfactoria no prueba las interacciones del navegador.

## Integración con PostgreSQL

Usa una base nueva y desechable en cada ejecución. El siguiente bloque Bash usa Docker, crea un contenedor temporal accesible solo por loopback, elige un puerto libre y elimina únicamente ese contenedor y sus volúmenes anónimos al terminar. Requiere haber compilado el monorepo. Para una base de pruebas gestionada por otro sistema, reproduce los pasos de CI con su URL de pruebas.

```bash
(
  set -eu
  password="$(node -p "require('node:crypto').randomBytes(20).toString('hex')")"
  container="$(docker run -d -e POSTGRES_DB=rubro_test -e POSTGRES_PASSWORD="$password" \
    -p 127.0.0.1::5432 postgres:16-alpine)"
  trap 'docker rm -fv "$container" >/dev/null' EXIT
  for attempt in {1..60}; do
    docker exec "$container" pg_isready -h 127.0.0.1 -U postgres -d rubro_test >/dev/null && break
    sleep 1
  done
  docker exec "$container" pg_isready -h 127.0.0.1 -U postgres -d rubro_test
  port="$(docker port "$container" 5432/tcp | cut -d: -f2)"
  export DATABASE_URL="postgresql://postgres:$password@127.0.0.1:$port/rubro_test"
  export RUBRO_ENFORCE_AUTH=true RUBRO_TEST_POSTGRES=true
  pnpm --filter @rubro/database db:migrate
  pnpm --filter @rubro/api exec vitest run test/purchasing-postgres.test.ts
  pnpm --filter @rubro/api exec vitest run test/pos-postgres.test.ts
)
```

Comprueba que ambas pruebas se ejecutaron y que ninguna fue omitida. Para cambios de esquema, revisa el SQL, el snapshot y el registro de Drizzle. Prueba también la actualización desde la versión anterior con una copia desechable. Documenta respaldo y recuperación antes de desplegar.

Con una base desechable migrada y ambas variables de prueba activas, ejecuta también `RUBRO_TEST_POSTGRES=true RUBRO_ENFORCE_AUTH=true pnpm --filter @rubro/api exec vitest run test/scope-postgres.test.ts`. No reutilices esa base en la prueba web del primer propietario.

## Probar la interfaz

Para verificar el menú completo consulta [QA-03 y sus requisitos](UI-AUDIT.md).

Para el entorno completo consulta [despliegue](deployment.md). Para ejecutar API y web tras compilar, prepara una base de laboratorio independiente, aplica las migraciones y configura `DATABASE_URL` y `RUBRO_ENFORCE_AUTH=true` en la terminal de la API. Define `NEXT_PUBLIC_API_URL` antes de compilar la web si la API no usa la dirección local predeterminada. Los comandos de inicio van en terminales separadas.

```bash
pnpm --filter @rubro/api start
```

```bash
pnpm --filter @rubro/web start
```

Comprueba [salud de la API](http://localhost:3001/health), incluida la conexión PostgreSQL. Abre [la caja](http://localhost:3000/pos) con una cuenta de prueba. Sigue el [manual](user-guide-rd.md). Verifica que el turno se recupera, que la reimpresión no crea otra venta y que el cierre cuadra. Registra el navegador y las comprobaciones que no pudiste realizar.

## Antes de fusionar

Revisa `git diff --check`, `git diff --cached --check` y la [plantilla de PR](../.github/PULL_REQUEST_TEMPLATE.md). Verifica permisos, conflictos y resultado de CI del último commit. Después de fusionar, confirma el estado del PR y el contenido de la rama principal. En una fusión squash, compara archivos o árboles en vez de exigir que coincidan los SHA de los commits.
