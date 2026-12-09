# da Salon Console

A local CRM prototype for salon account management and field operations. It opens in Accounts with the India Country Admin demo profile. The role switcher covers all seven roles and includes the individual demo users.

## Run locally

Use Node.js 22 or later with npm.

    npm ci
    npm run dev

Open the local URL printed by Next.js. The browser seeds the workspace on first use and keeps changes in IndexedDB for that origin. Use a new browser profile or clear that origin’s site data to restart the demo.

## What to try

1. Open an account from the table. Use **Open as page** to see all six account tabs and the related-record rail.
2. Create a task, change its due date, and check the Timeline. Open **My tasks** to work through a queue.
3. Create a note, add an action item, and open the saved note to turn the item into a task.
4. Schedule a visit, check in, and attach a report. Marking a pending visit missed creates a rescheduling task.
5. Change demo roles in the sidebar. Compare what a platform administrator, country operator, and field executive can see.

The workspace uses fictional data. External contact links are explicit click actions. The Partner activity control records a local demo event. Inbox, support, ads, earnings administration, and the other future modules have placeholders.

## Checks

    npm run lint:design
    npm run typecheck
    npm run build

The data model, seed, and scoped repository are in src/data. The UI uses da Salon tokens, Dice UI for interactive primitives, and Tablecn’s TanStack Table renderer for Accounts and Contacts. The copied registry components and their licenses live in src/vendor. See ASSUMPTIONS.md for prototype decisions and integration boundaries.
