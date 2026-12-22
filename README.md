# Tasted

Reviews of UK supermarket food. Scan a barcode or a receipt, see what other people thought, and add your own.

- **App**: React + Vite in `src/`, hosted on Vercel.
- **Everything else**: Supabase (Postgres, sign-in, photo storage, one edge function). The app talks to it directly; the rules in `migrations/` decide who can read and write what.

## Run it

```sh
cp .env.example .env    # fill in the Supabase publishable key
npm install
npm run dev
```

`npm test` runs the unit tests. `tests/db/run.sh` builds a scratch Postgres from the migrations and checks the security rules (set `PGHOST`, `PGUSER` and so on first).

## Where things are

| | |
|---|---|
| `src/screens/` | One file per screen |
| `src/lib/` | Data loading, navigation, barcodes, receipts, shopping list |
| `src/catalog.js` | Supermarkets, aisles, taste sliders and tags |
| `migrations/` | Database changes, in order. Never edit one that's been applied; add a new one |
| `supabase/functions/barcode-lookup/` | Looks up barcodes we don't have on Open Food Facts |

## Looking after it

- **Crashes** on people's phones: `select * from client_errors order by created_at desc;`
- **Reports** from users: `select * from reports where not resolved order by created_at desc;`
- **Snapshots** of everything people wrote are kept for 14 days in `backup.snapshots`, taken nightly.
- To undo the aisle and clean-up changes in migration 015, see the notes at the top of that file.

## Privacy policy

`src/screens/Privacy.jsx`, shown at `/privacy`. It describes what the app stores, so update it whenever that changes.

## Licences

Product data is from [Open Food Facts](https://world.openfoodfacts.org) under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), and product photos are CC BY-SA. The credits in the app must stay. The ODbL also means that if the app is public, our adapted product data has to be available under the same licence.
