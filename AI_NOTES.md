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