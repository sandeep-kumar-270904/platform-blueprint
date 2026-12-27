# StudentHub — Product Improvement & Maintenance Backlog (Phase 9)

| ID | Track | Problem & Evidence | Expected Benefit | Complexity / Deps | Verification Plan |
|---|---|---|---|---|---|
| **IMP-01** | **Critical Security** | Historical `backend/.env` secrets committed in early repo history (`IR-03`). | Eliminates credential replay exposure before live traffic. | Medium / Git history scrub + provider key rotation | Confirm fresh secrets fail old tokens (`401`). |
| **IMP-02** | **Quality / Maintenance** | `232` strict TypeScript errors in untouched pages (`PH0-001`) + `npm audit` (`45` root / `55` backend advisories). | Enables blocking `tsc --noEmit` in CI and clears high/crit CVEs. | Medium / Isolated PR batches | `npx tsc --noEmit` = 0 + full Jest/Vitest/Build green. |
| **IMP-03** | **Performance** | `react-pdf.browser` (`1.46 MB`) & main `index` (`737.6 kB`) exceed `500 kB` Vite target; Vitest lacks `@vitest/coverage-v8`. | Faster mobile LCP and measurable client coverage. | Low-Medium / Vite dynamic import + package cleanup | `npm run build` chunk sizes `< 500 kB` + Lighthouse check. |
| **IMP-04** | **Scalability** | Local disk uploads (`IR-01`) & in-memory Socket.IO maps (`IR-02`) limit backend to `1` instance. | Zero-downtime horizontal scaling & crash-proof file persistence. | Medium / S3/R2 + `@socket.io/redis-adapter` | Load + multi-instance WebSocket smoke test. |
| **IMP-05** | **Feature Completeness** | Retire or complete `/api/testimonials*` (`PH2-DIS-02`), duplicate export endpoints (`PH2-AC-01`), & remaining `116` ESLint hook warnings. | Eliminates dead routes & technical debt (`SH-009`, `PH1-DB-02`). | Low-Medium | Full E2E + Jest + Lint (`0` warnings target). |
