# Overview: Factory Floor workspaces

The Overview keeps one factory floor area. The representation selector offers **3D**, **Floor plan**, **Process / P&ID**, **Electrical**, **Telemetry**, **Factory Inventory**, and **Infrastructure**. The three insights views replace the former telemetry/inventory/infrastructure row underneath the legacy Overview; the named factory's detailed inventory list stays in the Inventory workspace.

- **Telemetry:** A bounded, searchable gallery of equipment observations shows up to six miniature trends at a time; **Previous equipment** and **Next equipment** page through sources without accumulating queries. Selecting a preview opens the full, existing `ObservationTrend` view with timestamp, scope, verification gaps, statistics, downloadable CSV for supported operational modes and a link to Analytics. A missing or incompatible trend displays **No verified readings**, never a fabricated curve. The overview's existing Last 60 min/Last 24 hours control synchronizes with this view.
- **Factory Inventory:** Complete current floor items are grouped by record type and zone/location. Status cards distinguish online, offline, maintenance, error, stale and unknown. These states can indicate possible downtime but are *not* a measured downtime duration. Links lead to authorized inventory records.
- **Infrastructure:** Existing administrator-restricted service evidence is preserved. Cybersecurity uses the separate security availability/overview APIs to display recorded finding severities and source coverage. Disabled, absent, stale and unavailable evidence are never shown as healthy. The view links to dedicated service-health and cybersecurity investigation workspaces.

Insights requests are initiated only while their view is open. Mini-chart requests are bounded by progressive reveal. Security remains subject to server-side authorization. The factory zone selector filters telemetry and inventory items within the current floor scope.

## Machines now and the operating state of an item

**Machines now** on the Overview and **Operating state** on the item page use the same `factory.floor` answer and the same rules in `shared/machine-state.ts`:

- A state comes only from a recorded maintenance stage or from a fresh measured speed with a verified unit. A connection that is up or down never decides it.
- Freshness is judged at the server time of the answer (`sampledAt`), so the clock of the computer does not matter. An answer holds for 75 seconds and is reloaded every 60 seconds. A page or tab opened more than 10 seconds after an answer loads the floor at once.
- Each value comes from the newest fresh sample of the machine itself or of a device that reads only this machine.
- On the item page, a newer verified speed that does not fit the state reloads the floor once. **Unavailable** means that the floor could not be loaded.

Known limits: the floor answer holds only the newest message of each asset and each device. A speed that is not in one of these messages, or that cannot be matched to one machine, is not seen:

- One device sends speed and temperature in separate messages, or several sensors report for one machine through one gateway. While another value is the newest, the machine shows **No current evidence** although its speed may be seconds old.
- In the same case, the section is missing on a freshly opened page if no other machine has sent a speed, and a planned or engineered asset leaves the list until its speed is the newest message again.
- One device reads several machines. The answer does not say which of them it measured, so its values are left out.

The page then says less than is known, not more. The browser does not keep an earlier speed to bridge the gap, because a later stop could be hidden in the same way. The full solution is the newest verified speed of each machine in the floor answer, which needs a server release.

## Qualification

- `server/machine-state.test.ts` and `server/floor-reload.test.ts`: freshness, overdue answers, reload timing, sources, units, stages and incidents.
- `e2e/data-workspace.spec.ts` covers the same rules on both pages. `e2e/industrial-connectivity.spec.ts` shows that an item page stays usable when the floor answers with an error.

- `e2e/factory-diagrams.spec.ts`: seven-view navigation, thumbnails, expand/switch/collapse, inventory grouping, security coverage, no write calls, mobile overflow, and 3D return.
- `e2e/overview.spec.ts`: in the complete synthetic factory, verifies absence of the old row, new panels and return to the factory floor.
- `e2e/visual-workspace-helpers.ts`: aligns the shared demo check with the moved inventory view.

Run the repo frontend TypeScript check, Vitest suite and Playwright suites before merging. Production deployment and live readings require separate qualification; this change is frontend-only and does not alter device commands, safety interlocks, or server permissions.

## Review hardening

The selected floor view, source and metric are retained in URL state. Live windows advance only while the page is active; valid explicit `at` timestamps remain pinned, and demo windows use recorded anchors. The source selector retains automatic quality-based selection and the separately labelled all-assets aggregate. Expanded graphs are larger than previews, receive keyboard focus and expose the existing source-specific assistant handoff. Factory Inventory includes a bounded searchable list and the same authorized item inspection path as the old inline list. Infrastructure explicitly describes workspace-wide evidence and filters security findings to live mode outside demo workspaces.
