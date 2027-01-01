# AI Blocker Pro 4.0.0 release candidate

## Live publisher audit (30 December 2026)
The browser audit inspected representative public homepages without installing or executing the extension. The following markup and asset sources were observed. This audit does not show that 4.0 blocked the ads in an actual browser.

| Site | Observed ad-related evidence | v4.0 handling |
|---|---|---|
| Ratopati | npcdn.ratopati.com/media/promo/; .adv-item[data-adv-id] | Scoped image requests and verified ad-only wrappers |
| Annapurna Post | adalytics3.prixacdn.net/media/albums/; .adalytics_ad[data-ad-id], .adalyticsblock, .bigyapan | Scoped image requests and verified ad-only wrappers |
| Baahrakhari | baahrakhari.com/uploads/bigyaapan/; responsive .bigyaapan-item, .bigyaapan-box, and .modalbox opening advertisement | Scoped images, grouped wrappers, exact ad-modal skip control |
| Nepal Press | Shared wp-content/uploads path; .gam-each-npad with gam-npad- ID, .gam-npad-position-wrap | Cosmetic-only verified wrappers; no blanket upload blocking |
| The Kathmandu Post | assets-cdn.kathmandupost.com/uploads/source/ads/; .bg-lightgray.full-width.text-center containing responsive creatives | Scoped image requests and verified ad-only wrappers |
| Hamro Patro | No matching ad marked images/slots observed on inspected homepage | Existing generic and network layers; no site-specific rule invented |
| Dailymotion | No matching ad marked images/slots observed on inspected homepage | Existing video/network layers; actual playback NOT tested |
| Speedtest | Page inspection unavailable | No claimed result |

Prior publisher / tracker / popup / video rules are retained, with independent layer switches. Strategy is to prefer verified ad paths and strong structural corroboration over wide image dimensions or all-GIF blocking. The user can change settings or use the existing manual element picker when an ad escapes detection.

## Automated validation
See TEST_RESULTS.txt for exact validation output. Browser-based smoke tests were attempted but the local Chromium executable was unavailable. The live audit was performed separately using a cloud browser without the installed extension.

## Before publishing
- Install unpacked and confirm Chrome shows version 4.0.0 with no manifest/worker errors.
- Disable other blockers during comparison.
- Retest Kantipur, Setopati, Onlinekhabar and every representative site accessible to you with a hard reload. Compare disabled/enabled views. Check opening ad dismissal, mobile-responsive banners and article links.
- Re-run the original adblock benchmark with the same settings: tracker filtering and optional error monitoring on, balanced sensitivity. Benchmark results are not a guarantee of actual coverage.
- Check login, navigation, checkout, download, video playback, trusted-site exemptions, pause/resume and page layout. Disable error-monitoring protection if a site depends on its SDK.
- For local synthetic fixtures, run RUN_DEMO_WINDOWS.bat then open http://127.0.0.1:8765/advertising-figures-demo.html and http://127.0.0.1:8765/selective-popup-demo.html.
- If an ad remains, use the element picker only on the actual ad or send a screenshot and URL for review. Do not click suspicious adverts.
- Review Chrome Web Store privacy and permission disclosures. The store-format ZIP is a candidate for submission after your real-browser validation; it has not been published or approved.
