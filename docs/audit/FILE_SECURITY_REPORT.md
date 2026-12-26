# StudentHub — File Upload & Download Security Report

## 1. Private Verification & Evidence Uploads (`backend/routes/uploads.js`)
- **Upload Validation:** Enforces Multer file-size caps, MIME/extension allowlisting, and magic-byte header inspection (`validateUploadedFileContent`).
- **Image Sanitization:** Image uploads are re-encoded via `sharp` to strip embedded payloads/EXIF metadata.
- **Storage Quota & Cleanup:** Per-user storage quota enforced via `checkUserStorageQuota`; failed writes call `safeUnlink(req.file?.path)`.
- **Private Storage & Retrieval (`GET /api/uploads/private/:id`):**
  - Stored outside public webroot under `backend/private_uploads/evidence`.
  - Validates `mongoose.Types.ObjectId.isValid(id)`, checks `doc.visibility === 'private'`, and verifies `doc.ownerId === req.user.id || role === 'admin' || adminRole in ['super', 'moderator']`.
  - Protects against path traversal via `path.resolve(PRIVATE_UPLOAD_DIR, doc.storageKey)` prefix check (`startsWith(PRIVATE_UPLOAD_DIR + path.sep)`).
  - Sets `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and sanitized `Content-Disposition`.

## 2. Public Uploads & Residual Notes
- Express serves `/uploads` from `backend/uploads` for intentionally public media (e.g., cover art, posters). No executable server-side rendering occurs on `/uploads`.
- **Deployment Note:** StudentHub does not integrate an external ClamAV/cloud malware scanner; deploying behind object-storage AV scanning (e.g., S3 malware scanning / Cloud Storage scan) is recommended before high-volume production file sharing.
