# StudentHub — Browser & Device Compatibility Report (Phase 7)

## Tested Combinations (`http://localhost:8080` + `:5000`)
| Browser / Engine | Viewport(s) | Scope Executed | Result & Observed Notes |
|---|---|---|---|
| **Chromium (Playwright Browser Verifier)** | Desktop `1280x800` | `/`, `/auth` sign-up flow, `/dashboard`, `/notes`, `/events`, `/mentors`, `/team-hunt`, `/notifications` -> `/settings/notifications`, `/admin` RBAC | **PASSED:** `0` console errors, `0` HTTP `>= 400` / `>= 500` failures across all routes after `/notifications` redirect fix. |
| **Chromium (Playwright Browser Verifier)** | Mobile `390x844` | `/`, `/events`, `/dashboard` + mobile nav drawer | **PASSED:** `0` console errors, `0` document horizontal overflow (`html`/`body`/`header` width `382.4px <= 390px`, `main` `342.4px–345.8px <= 390px`, `wideEls: []`). Mobile drawer (`300px x 844px`) opened cleanly. |

## Untested Combinations (`NOT EXECUTED`)
- **Firefox (Gecko)** & **Safari (WebKit / iOS):** Unavailable in this Windows host environment; cross-browser testing on Gecko and WebKit remains unverified.
- **Dedicated Tablet (`768px–1024px`) Live Matrix:** Tailwind `md:`/`lg:` responsive breakpoints inspected structurally; live tablet Playwright session queued for CI cross-browser matrix.
