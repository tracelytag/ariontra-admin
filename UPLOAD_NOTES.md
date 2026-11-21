# ARIONTRA Admin — Upload Notes

This archive preserves the original project folder hierarchy, including all nested folders under `artifacts/`, `lib/`, and the complete `wiki/` directory.

## Excluded from this GitHub upload
- `lib/db/traclytag.db` — local SQLite database containing seeded company, user, product, location, batch, code, device and customer-scan records. Do not commit database data or password hashes.
- `old-codes.txt` and `perfect-codes.txt` — standalone legacy code snapshots; not required as active source files.
- `k8s/01-configmap-secrets.yaml` and `k8s/01b-postgres.yaml` — contain hard-coded credentials. Recreate these deployment secrets securely outside Git; do not commit real credentials.

## Important security caveat
The supplied application source and some documentation still contain demo/default credentials and seed-account examples (including in reset/seed and login-related code). This archive has NOT been represented as security-clean or production-ready. Keep this repository private, do not use those demo accounts in production, and have the credentials/seed flow remediated before deployment or exposing the repository to additional collaborators/AI agents.

`.env.example` has been replaced with placeholders. Create your own local `.env` from it and never commit `.env`.
