# Prototype assumptions

- The app uses the supplied CRM workflow and da Salon’s white and dark themes. Dice UI and Tablecn components share the app’s tokens. Dates use the workspace timezone and forms retain the existing IndexedDB record shape.
- The app follows the explicit stage enum in DATA_MODEL.md. The rendered path therefore distinguishes Activated and Subscribed. The documented prototype seat-size enum includes the 13–15 band.
- Role and record scope follows DATA_MODEL.md. Country Support edits contact information and can create or manage its own work. Private notes and their linked tasks are visible to the author. An FE can find unassigned territory prospects through the prospect view and claim them. The default FE view focuses on their assigned accounts.
- The scope checks and audit journal live in the mock repository. IndexedDB contains the fictional dataset so a person can switch demo roles. Production needs server-side authorization and persistence.
- India and Singapore have fictional active accounts. Mobile check-in can request the browser location or use a demo check-in. A signed-in staging session and live Partner data are outside the mock environment.
- The supplied rule list runs on seeded Partner facts. The repository refreshes while open. Visits that pass the end of the scheduled day are handled when the workspace next opens or refreshes.
- Account tables use bounded pagination for large record sets. The calendar and board show the records matching the selected view.
- Billing amounts, notifications outside the app, communications integration, dashboards, and territory administration are future modules. Fee waivers and trial extensions only update the fictional account record.
