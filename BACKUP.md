# Backup & Restore

## Local encrypted backup (implemented)

The web app supports encrypted export/import from Settings → Backup & restore.

### Format

Versioned JSON envelope (`.backup`):
- `format`: `household-os-backup`
- `version`: 1
- `createdAt`, `householdId`
- `kdf`: `PBKDF2-SHA256`
- `iterations`: 210000
- `saltB64`, `ivB64`, `cipherB64`

Payload (encrypted) contains household tables and meta.

### Crypto

- Key derivation: PBKDF2-SHA256 (210,000 iterations, 16-byte random salt)
- Encryption: AES-256-GCM (12-byte random IV)
- Authentication: GCM tag (decrypt fails on wrong passphrase or tampering)

Backups include the v2 tables (`inventory`, `mealPlan`, `maintenance`, `documents`, `sharedExpenses`, `settlements`). Restoring a v1 backup into the current app is supported: missing v2 tables are treated as empty, and no existing data is lost outside the explicit restore transaction.

### Restore behavior

- Restore is explicit user action.
- Backup is decrypted and validated before applying.
- Current local DB tables are cleared and replaced with backup contents (restore/replace). A merge/preview flow should be added for production multi-device conflict cases.
- Keep passphrase safe: lost passphrase means backup cannot be recovered.

## Cloud backup (target)

- Client-side encrypt before upload.
- Server stores only encrypted blobs + metadata.
- Object storage for snapshots.
- Backup history/retention and integrity checks.
- Never describe TLS as end-to-end encryption.