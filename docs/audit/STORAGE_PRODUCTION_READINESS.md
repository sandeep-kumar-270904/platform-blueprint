# StudentHub — Storage & File Delivery Production Readiness (Phase 8)

## Current Architecture (`routes/uploads.js`, `utils/uploadSecurity.js`, `server.js`)
- Public uploads (`avatars`, `hostels`, general course assets) store under `backend/uploads/` and serve via `/uploads`.
- Private verification documents store outside `/uploads` under `backend/private_uploads/` and require owner/admin JWT auth + path traversal check on `GET /api/uploads/private/:id`.
- Raster images are inspected by magic bytes and re-encoded via `sharp` to strip EXIF/polyglot data; upload byte quotas prevent disk exhaustion.

## Production Requirements & Risks
1. **Persistent Disk Requirement (Render):** Container rebuilds erase ephemeral local storage. Mount a Render Persistent Disk to `backend/uploads` and `backend/private_uploads` prior to live traffic, OR migrate file writes to S3/Cloudflare R2 with signed downloads.
2. **File/DB Consistency:** Orphaned uploads after record deletion or aborted writes should be swept via periodic disk-vs-DB reconciliation script (`fs` vs `Note`/`User`/`RoommateVerificationRequest` references) after snapshot verification.
3. **Backup Policy:** Include persistent disk snapshots (Render Disk Snapshots) alongside MongoDB Atlas snapshots so restored DB references point to existing media objects.
