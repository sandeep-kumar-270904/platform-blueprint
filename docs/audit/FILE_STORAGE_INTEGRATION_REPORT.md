# StudentHub — File Storage & Upload Integration Report (Phase 6)

**Scope:** `backend/routes/uploads.js`, `backend/utils/uploadSecurity.js`, `backend/routes/adminVerification.js`, `backend/routes/roommateVerification.js`.

## 1. Architecture & Storage Pipeline
- **Storage Backend:** Local disk storage organized by purpose directory (`uploads/public`, `uploads/private`, `uploads/hostels`, `uploads/avatars`, `uploads/resumes`).
- **Security Pipeline (`uploadSecurity.js` + `uploads.js`):**
  - Multer extension + MIME allowlist filtering with bounded file size limits.
  - Magic-byte file signature inspection (`file-type` / binary header checks).
  - Per-user upload quota checks before finalizing storage.
  - `sharp` raster image re-encoding to strip EXIF metadata and neutralize polyglot image payloads.
  - Private verification artifacts stored outside static public serving, retrieved exclusively via owner/admin-authenticated `GET /api/uploads/private/:id` with path traversal guards.
- **External Cloud Object Storage (S3/R2/GCS):** Not configured in repository; disk adapter + relative `/uploads/...` URL resolution normalized on frontend via `resolveMediaUrl()` (`PH0-004`).

## 2. Production Operational Consideration
- Because disk storage resides on the local container filesystem, horizontal scaling across ephemeral dynos (e.g. Render/Railway restarts) requires mounting a persistent volume at `/uploads` or migrating `uploadSecurity` / `routes/uploads.js` to S3-compatible object storage with signed URLs before multi-instance production deployment.
