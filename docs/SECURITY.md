# Security considerations

`envguard` helps you validate and manage environment variables safely. It is **not** a secrets vault.

## What envguard protects against

- Accidental logging of values marked `sensitive: true` in validation errors, snapshots, `inspect`, and CLI verbose mode
- Prototype pollution when parsing JSON environment values (`__proto__`, `constructor`, `prototype` keys are rejected)
- Silent misconfiguration via aggregated validation errors and strict environment mode
- Overwriting existing process environment values when loading `.env` files

## What envguard does not protect against

- A compromised Node.js process, host, or CI runner can still read `process.env` and memory
- Values not marked `sensitive` may appear in error `input` fields (non-secret debugging aid)
- Heuristic “looks sensitive” warnings are best-effort; always mark secrets with `sensitive: true`
- `.env` files on disk are plain text; protect them with OS permissions and never commit secrets
- Generated `.env.example` files must never contain real credentials (envguard leaves sensitive examples blank)

## Recommendations

1. Mark every secret with `sensitive: true`
2. Use `environments.production.strict: true` in production
3. Run `envguard check` and `envguard validate` in CI
4. Prefer secret managers / platform env injection in production over checked-in `.env` files
5. Treat configuration snapshots as potentially sensitive metadata even when values are redacted

## Reporting vulnerabilities

Please open a private security advisory on the GitHub repository or email the maintainer listed in `package.json`.
