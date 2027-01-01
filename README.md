# AI Blocker Pro

A privacy-focused Chromium browser extension for local ad detection and filtering, developed as an electronics and information engineering student project.

**Version:** 4.0.0 (release candidate) · **Platform:** Chrome 120+ / Chromium desktop · **Status:** Testing

## Features

- Network-level ad and optional tracker filtering using Manifest V3 declarative rules.
- Local lexical text classification combined with page-structure and advertising signals.
- Cosmetic filtering for banners, sponsored elements and overlays, including selected Nepali news publishers.
- Selective ad-popup and redirect protection, with safeguards for legitimate new-tab links.
- Video ad assistance for recognized player states, including skip attempts and reversible masking.
- Per-site trust rules, custom filters, dashboard and pause controls.

The extension has no external AI inference service. It does not guarantee universal ad removal or zero false positives.

## Install from source

1. Download or clone this repository.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the `extension` folder (not the project root).
4. Pin AI Blocker Pro and refresh existing tabs.
5. If another blocker is installed, temporarily disable it for isolated testing.

This is an unpacked developer installation, not a Chrome Web Store approval.

## Repository layout

| Folder | Purpose |
|---|---|
| `extension/` | Browser extension, UI, model and filter data |
| `training/` | Source datasets, model training and filter/bundle build tools |
| `tests/` | Automated tests and local browser fixtures |
| `docs/` | Detailed release history and documentation |

## Development

Requirements for tests: Node.js 22 or newer and Python 3.

```sh
npm test
python tests/validate.py
python training/build_bundles.py --check
```

After editing individual content scripts, regenerate bundles:

```sh
python training/build_bundles.py
```

See [release notes](RELEASE_NOTES.md) and [detailed release history](docs/RELEASE_HISTORY.md) for implementation details and rebuild instructions. See [contributing](CONTRIBUTING.md) for test and reporting guidelines.

## Privacy and limitations

Filtering is performed locally. Settings and aggregate statistics are stored in browser storage. Broad website access is needed for filtering and selective navigation protection. See [privacy details](docs/PRIVACY.md).

Some unmarked advertisements, server-inserted video ads and changing website layouts may evade filtering. If a site breaks, pause protection, use the site allowlist or disable the affected layer and reload.

## License and Third-Party Data

The original AI Blocker Pro source code is released
under the MIT License.

Copyright (c) 2027 Yubak Rawat.

See the [LICENSE](LICENSE) file for details.

The bundled EasyList source and derived filter data
retain their separate CC BY-SA 3.0 license.

See [THIRD_PARTY_FILTERS.md](THIRD_PARTY_FILTERS.md)
for attribution and licensing details.
