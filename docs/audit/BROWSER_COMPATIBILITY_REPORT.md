# StudentHub — Browser & Device Compatibility Report (Phase 7)

## Tested Combinations (`http://localhost:8080`)
| Browser / Engine | Viewport(s) | Routes Tested | Result & Observed Notes |
|---|---|---|---|
| **Chromium (Playwright Browser Verifier)** | Desktop `1280x800` | `/`, `/admin` -> `/auth`, `Sign in` modal | **PASSED:** `0` console errors, `0` failed HTTP requests, `0` horizontal overflow (`scrollWidth <= innerWidth`). Minor visual overlap of top-right floating `Home` / theme pill over `/auth` decorative background artwork. |
| **Chromium (Playwright Browser Verifier)** | Mobile `390x844` | `/`, `/admin` -> `/auth`, `Sign in` modal | **PASSED:** `0` console errors, `0` horizontal overflow (`overflowing: []`). `End`-key instant jump left mobile footer invisible until incremental wheel scroll triggered `IntersectionObserver`. |

## Untested Combinations (`NOT EXECUTED`)
- **Firefox (Gecko)** & **Safari (WebKit / iOS):** Not installed / unavailable in this Windows verification environment; cross-browser testing on WebKit and Gecko remains unverified and is recommended prior to broad public release.
- **Tablet (`768px–1024px`) Dedicated Live Audit:** Audited structurally via Tailwind `md:`/`lg:` breakpoints in Vitest/code review; interactive tablet browser verification pending CI E2E matrix expansion.
