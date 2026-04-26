# powergrid-price-notifier

Browser notifications when day-ahead grid power prices flip **negative** (paid to consume) and when they flip **back to positive** — useful for manually starting heaters/heavy loads or toggling a solar inverter that has no API.

**Live page:** https://indyjonesnl.github.io/powergrid-price-notifier/

## How it works

- Pulls day-ahead spot prices from [energy-charts.info](https://api.energy-charts.info/) (Fraunhofer ISE / SMARD.de, CC BY 4.0). No API key, no account.
- Runs entirely in the browser. All settings persisted in `localStorage`. No backend.
- Detects sign flips in the price series and schedules a `Notification` per configured trigger.
- Two triggers, each independently configurable:
  - **Going negative** — e.g. notify 5 min *before* to disable a solar inverter / start a heater.
  - **Returning to positive** — e.g. notify 5 min *before* to re-enable the inverter / stop loads.
- Lead time per trigger: minutes or hours, before or after the flip.
- Supports 15-minute or hourly mode (set once based on your contract). Hourly mode averages the 15-min slots so you don't get notified for sub-hour flips that wouldn't appear on an hourly bill.
- Bidding zone selectable (NL, BE, DE-LU, FR, AT, CH, DK, NO, SE, FI, ES, PT, IT-North, PL, CZ, SK, HU).

## Limitations

- **Tab must stay open.** No service worker / push, so notifications only fire while the page is loaded (a pinned tab works fine). This was a deliberate trade-off to keep the project a zero-build static site.
- Uses raw day-ahead spot prices from energy-charts (TSO data via SMARD), not your retailer's consumer total (energy + tax + markup). Negative *spot* is the right signal for "the grid wants to pay you" — your actual contract economics may differ.
- **CORS proxy required.** `api.energy-charts.info` does not allow browser cross-origin requests. The page fetches via a public CORS proxy (default: `https://api.codetabs.com/v1/proxy/?quest=`). The proxy operator therefore sees each request URL — no PII, just a bidding-zone code, but it's a third-party trust dependency. You can swap proxies in the Settings panel — known working alternatives:
  - `https://api.codetabs.com/v1/proxy/?quest=` (default)
  - `https://corsproxy.io/?url=` (browser-only, may rate-limit free use)
  - self-hosted (any reverse proxy that adds `Access-Control-Allow-Origin: *`)

  Leaving the field blank attempts a direct fetch (currently fails for energy-charts).

## Local development

No build step. Serve the directory:

```sh
python3 -m http.server 8000
# open http://localhost:8000/
```

## Deployment

GitHub Pages, served from `main` branch root. After pushing changes:

1. Repo → Settings → Pages → Source: `main` / `(root)`.
2. Wait for the Pages build, then visit https://indyjonesnl.github.io/powergrid-price-notifier/.

## License

MIT — see [LICENSE](./LICENSE).
