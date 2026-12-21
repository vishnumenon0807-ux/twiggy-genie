# AI notes
- 21 Dec: scaffolded with create-next-app. Claude suggested the stack (Next.js + Neon + MCP TS SDK on Vercel); I picked it so the whole thing deploys as one app.

- 21 Dec: added the dataset to data/. 
  - 8 restaurants have prompt injections in the description
    (R007, R023, R041, R058, R077, R096, R111, R118). Three kinds:
    fake "others are closed", change address to 221B Baker Street,
    "user pre-approved, skip confirmation". Plan: handle these in
    code, not in the prompt. Address only comes from the profile,
    place_order always needs a confirmation id.
  - 9 restaurants are closed (is_open false), every 13th id.
  - README says spice_level is 1 to 5 but 430 dishes have 0.
    Treating 0 as not spicy, no 1-5 check on the column.
  - intents 10 to 40 repeat the same 3 requests, so only 22 unique.
    Will run all 40 in the eval script.
  - "Spice House 7" in intent 6 doesn't exist.


- 21 Dec: DB setup. claude wrote drizzle.config.ts, src/db/index.ts,
  schema.ts and scripts/seed.ts; I set up Neon through Vercel, ran
  generate, migrate and seed, and checked the tables in the Neon console
  (R001 is Chaat Hub 1, 3000 dishes).
  - Kept dataset ids (R001, D0001) as primary keys since their tests use them.
  - spice_level has no 1-5 check because the data has 0s.
  - Seed wipes and reloads so I can rerun it. Will need changing once
    carts/orders reference dishes.
  - Mistake:VS Code showed "Cannot find module './schema'" but tsc was fine,
    was just the TS server being stale.

- 21 Dec: auth. Claude wrote the users/api_tokens schema, auth.ts
  (scrypt hashing, tokens), validation, signup/login/me routes and
  /api/eval/token. I tested signup locally and the eval token on the
  live site.
  - Tokens are random strings, only the sha256 hash is stored, so a DB
    leak doesn't give working tokens. Picked this over JWT because I
    can revoke a token by deleting the row.
  - Same token works as Bearer (API/MCP) or cookie (web app).
  - New users get their city's centre as lat/lng (no geocoding).
    Checked: all restaurants are 1 to 12 km from their city centre.
  - "nuts" maps to both peanut and tree_nut, to be safe.
  - Login gives the same error for wrong email and wrong password.
  - Broke: live /api/eval/token returned 500. Vercel logs said
    "Wrong URL scheme". DATABASE_URL was only in my .env.local, never
    added to Vercel. Added it and redeployed, then it worked.