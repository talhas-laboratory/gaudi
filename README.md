# GAUDI

GAUDI is a semantic control plane for preserving intent and provenance as work moves from ambiguous requests to executable artifacts.

The project is currently grounded by the canonical context corpus in [`context/`](context/README.md). Read that corpus before making architectural or product decisions.

The first implementation target is a Cursor-oriented software workflow:

`feature request -> intent clarification -> codebase impact architecture -> implementation context -> acceptance-test derivation -> code change -> validation`

The repository begins with specifications because GAUDI's primary risk is building technically plausible machinery around an underspecified semantic model.

## Development

The workspace uses Node.js `24.18.0` and pnpm `11.20.0`. With the pinned Node version active,
bootstrap a checkout with:

```bash
corepack enable && pnpm install --frozen-lockfile
```

Run the current aggregate quality gate with:

```bash
pnpm verify
```

The first persistence slice is a file-backed SQLite adapter. Run its explicit migrations against the
default local database (or provide `--database PATH`):

```bash
pnpm db:migrate
pnpm db:verify
```

Migration format, rollback behavior, and the disposable integration fixture are documented in
[`docs/operations/sqlite-migrations.md`](docs/operations/sqlite-migrations.md). Packages expose only
their declared public entry points; domain tables are added by their owning milestone rather than
hidden in the persistence adapter.
