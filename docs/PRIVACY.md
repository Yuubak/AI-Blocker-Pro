# Privacy notes for v4.0

The extension evaluates page elements and eligible browser requests locally to implement ad filtering and popup/video assistance. It stores configuration, site rules and aggregate usage counters in Chrome local storage; temporary per-tab and navigation-protection state uses session storage. There is no external AI inference endpoint in this release.

Permissions:
- storage: preferences, counters and temporary state.
- declarativeNetRequest: browser-level filter rules.
- tabs and webNavigation: detect and selectively handle unwanted new-tab navigation.
- webRequest: observe navigation requests and redirects for popup classification.
- HTTP/HTTPS host access: inspect pages and apply rules across websites.

Settings can be exported/imported and statistics can be reset in the extension UI. Review exported settings for custom domains or selectors before sharing them. These notes describe the included code, not an independent privacy audit.
