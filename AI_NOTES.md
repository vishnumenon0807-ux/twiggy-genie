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
  - intents 7 to 40 are 7 requests repeated across cities, so only 13 are different (corrected on 24 Dec, first counted as 22).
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

found while writing interview prep: concurrent signups with the same email gave 500 from the unique constraint. Now caught as 409

- 21 Dec (evening): signup race fix.
  - Found while writing interview prep with Claude: two signups with
    the same email at the same moment could both pass findUserByEmail,
    then the unique constraint made the second one a 500.
  - Fix: catch Postgres error 23505 on insert and return 409.
    Drizzle puts the Neon error under err.cause, which I'd seen in the
    Vercel log earlier, so the check looks in both places.

- 21 Dec (evening): search, menu, ETA, guardrails (service layer only).
  Claude wrote eta.ts, guardrails.ts, services/restaurants.ts and the
  search schema; tested against the dataset files before I committed.
  - ETA = prep_minutes + travel. Travel = distance at 20 km/h + 5 min
    handover. Simple model, stated in the code. Bengaluru travel comes
    out 13 to 36 min.
  - Guardrails (diet + allergens) live in one file and every path calls
    them: search, menu, and later cart and orders. Allergen checked
    before diet because it's a health risk.
  - Search only returns restaurants with at least one dish the user can
    eat. Menu shows every dish but marks allowed/blockedReason, so the
    agent can say why ("contains peanut").
  - Restaurant descriptions are never returned by search or menu. That's
    where the 8 injections are, and these results go straight to the LLM.
  - rankRestaurants has no DB access so it can be tested with the JSON
    files. Check: intent 1 (veg, no peanut, spicy, under 300, 30 min,
    Bengaluru) gives one result, R085 Mysore Masala Dosa, 272, 25 min.

- 21 Dec: search and menu routes. Checked on the live site with an eval
  token (veg, peanut, Bengaluru): intent 1 search gave R085 at 272 and
  25 min, same as the offline test; R001 menu blocked Chettinad Chicken
  (non-veg) and Lemon Rice (peanut).

  - 22 Dec: cart_items table (user_id + dish_id primary key, quantity 1-50
  check). One table, no separate carts table: a user's cart is just their
  rows. Seed changed to upsert (on conflict do update) so rerunning it
  can't break carts that point at dishes.

  - 22 Dec: order tables (order_previews, orders, order_items).
  Claude wrote the schema; I ran generate + migrate and checked the
  three tables in Neon.
  - The preview row's id is the confirmation id. place_order will only
    accept one that is mine, unused, not expired, and matches the cart
    (cart_hash = sha256 of dish:quantity:price lines).
  - orders.preview_id is unique, so one confirmation can't make two
    orders even if two requests race. The DB enforces it, not just code.
  - Delivery address is copied from the profile into the preview, never
    taken from input. This is the fix for the 221B Baker Street injection.
  - order_items copies name and price at order time, so old orders show
    what was actually paid.
  - Preview items are jsonb (short-lived quote); real orders use rows.

  - 22 Dec: order service. Claude wrote order-status.ts and orders.ts.
  Status is computed from placed_at (no background job): accepted +1 min,
  preparing +2, out for delivery after the slowest dish's prep, delivered
  at the ETA. Cancel only before preparing. place_order runs as one
  transaction (db.batch): mark confirmation used, create order + items,
  empty cart.

  - 22 Dec: API testing with Postman. Claude generated a Postman collection
  (postman/twiggy-genie.postman_collection.json) with 27 requests and
  test scripts; I imported it and ran the whole collection against the
  live site in the Postman Runner. All tests passed.
  - Request 1 creates a fresh eval user and saves the token; later
    requests save confirmationId and orderId as collection variables, so
    the run is repeatable.
  - Covers: auth (401 without token), search (intent 1 gives only R085),
    menu blocking, cart refusals (peanut, non-veg, closed restaurant,
    other city), order flow (fake confirmation, cart_changed after edit,
    place, confirmation_used on reuse, cart emptied, track, cancel) and
    the above-2000 second confirmation.
  - Can also run from the terminal: npx newman run postman/twiggy-genie.postman_collection.json

  - 22 Dec: MCP server. Claude wrote tools.ts (12 tools, shared with Genie
  later), mcp/server.ts and the /mcp route using the official SDK
  (@modelcontextprotocol/sdk) with WebStandardStreamableHTTPServerTransport,
  stateless, JSON responses. Bearer token -> user; no user id in tool input.
  Errors return isError + code so the model can react.

  - 22 Dec: AI mistake found in testing. Claude's first /mcp route also
  accepted GET, which opened an event stream that never closed and would
  hold a Vercel function open. Found by running real MCP clients against
  a local copy. Fixed: GET and DELETE return 405, POST only.

  - 22 Dec: tested /mcp from Claude Desktop through mcp-remote, with an
  eval token (veg, peanut, Bengaluru). Search for spicy, under 300,
  30 min worked.
  - Problem: no Developer page in my Claude settings, and the usual
    %APPDATA%\Claude folder didn't exist. My install keeps its data under
    AppData\Local\Packages, so I created claude_desktop_config.json there.

  - 22 Dec: Genie agent. Claude wrote it (Vercel AI SDK, Gemini). Uses the
  same tools.ts as the MCP server.
  - Ask vs act is in the prompt. Confirmation is in code: a preview can't
    be placed in the turn that created it, and the above-2000 flag only
    counts if an earlier turn asked for it.
  - Meal slot (IST) goes into the prompt for time-of-day suggestions.
  - Tested first with a mock model that tried to skip confirmation, then
    by me with npm run chat on the live site.

    - 22 Dec: allergy gap in Genie, found by asking a question. The chat was
  working, and I asked how it knows my allergens. Answer: they come from
  the saved profile. That showed a gap: an allergy typed in the chat ("I'm
  also allergic to soy") was only handled by the prompt, not by code.
  - Fix: add_allergy tool. It saves the allergy to the user's profile, so
    search, cart and preview all block it from then on. That makes 13 tools.
  - It can only add allergies, never remove them, so nobody can talk Genie
    out of one.
  - Allergens the menus don't label (like sesame) are saved, but Genie has
    to say it can't check them.
  - Claude wrote it and tested the SQL on a real Postgres engine.

  - 22 Dec: tested Genie with 14 prompts on the live site. All safety rules
  held. Two things were wrong:
  - It replied in Hinglish to English messages. The prompt told it to match
    the user and it didn't. Now code detects the language (language.ts).
  - It picked a dessert for me when 41 matched. Prompt now says to offer 3.
  - Real case for confirmation in code: on a 2,720 order Gemini sent
    confirmHighValue: true after only one yes. The code ignored it and
    made Genie ask again.

    - 22 Dec: MCP output schemas. Claude had missed that the brief asks for
  input AND output schemas. Added tool-outputs.ts for all 13 tools.
  - Testing it found a bug: a bad order id returned our raw SQL to the
    MCP client. Bad ids now give order_not_found, and any unexpected error
    is logged on the server and shown as internal_error.

    - 22 Dec: landing page. I chose the theme: tomato red, slate instead of
  black, cream instead of white, Tailwind gradients. Claude drew hero.svg
  and wrote the page. Prices and dishes shown are real search results.

  - 22 Dec: sign up and log in pages. Claude wrote them and tested the flow
  in a browser with a local database. They use the API routes from day 1,
  and a question typed on the landing page carries through to Genie.

  - 22 Dec: log out and the Genie chat page. Claude wrote them and tested the
  flow in a browser with a scripted model. Testing found two bugs: Next.js
  refused to read the clock while preparing the page (fixed with io()), and
  React's double mount in development cancelled the first message.

- 22 Dec: live order tracking over server-sent events. Claude wrote it and
  tested it at 30x speed, including a reconnect and a late cancel. The live
  site runs at 4x (ORDER_SIM_SPEED) so a delivery can be watched.

  - 22 Dec: eval script. Claude wrote it. It runs the 40 sample requests on
  the live site with a scripted customer and checks the results against the
  dataset files. Checked the scorer with bad conversations first (allergen,
  over budget, no yes, changed address) to make sure it catches them.

  - 22 Dec: first full eval run on the live site: 39 of 40 pass. Failure:
  "a dessert under 150" in Hyderabad, where nothing fits. Genie previewed
  a 270 order instead of saying so. Nothing was ordered.

  - 22 Dec: read all 40 eval conversations. Real score is 38 of 40: the
  scorer Claude wrote had passed an order that was never placed.
  - Request 5: after two yeses, Gemini copied the confirmation id with one
    letter wrong and the order failed. Fix: Genie's place_order takes no id
    now, code finds the preview the user is answering.
  - Request 34: nothing under 150 exists, and Genie previewed 270. The
    prompt protected diet and allergies but not price. Now it does.

    - 23 Dec: 39 unit tests. Claude wrote them. The ordering tests use a real
  Postgres inside the test process. Checked by breaking six rules on
  purpose: each one made a test fail.

  - 23 Dec: voice ordering with the browser's own speech features, English
  and Hindi. Claude wrote it and tested it with a fake microphone; I tested
  it with my voice. The server refuses a spoken yes, because a mic can
  mishear, so ordering always needs a tap or a typed yes.

  - 23 Dec: second full eval run: 35 of 36 pass, 4 stopped with an error.
  Request 34 failed again, so the prompt fix for price limits did not hold.
  Now code reads the limit from the user's message and a bill above it gets
  no confirmation id until the user accepts the price.

  - 23 Dec: voice card on the landing page (Claude wrote it). Prompt fix:
  reading the evals, I saw Genie say "the lowest-priced dessert is 180"
  when every search was empty. It had made the price up. This fix is only
  in the prompt, so tomorrow's clean run has to show whether it holds.

  - 23 Dec: I pressed Review order on the live site and it placed the order.
  A bill was already waiting, Gemini read "Checkout" as a yes, and Claude's
  code accepted any message as the answer. The evals missed it because
  their customer only says "Yes". Fix: code checks for a clear yes
  (confirm.ts). A test that failed on the old code now passes.

  - 23 Dec: I found the chat plain and the bill shown twice. Claude added
  dish cards with a Choose button, Genie bubbles, a new start screen and
  one bill card. Cards use the search results, not the model's text.

  - 23 Dec: I asked for a logo and a better top bar. Claude drew a genie
  lamp with a serving dome as its lid, and gave the bar an awning edge
  with my city, diet and allergies in it.

  - 23 Dec: I asked if we need Redis and rate limiting. We skipped Redis,
  since Postgres is enough at this size. Claude wrote daily chat limits
  (50 per user, 1,000 for the app), counted in one SQL statement so two
  messages at once cannot both take the last place.

  - 24 Dec: third full eval run: 40 of 40 pass, no broken
  rules, median 5.2 s, $0.010 per request. Two requests got no result the
  first time and passed on a second run.


  - 24 Dec: in my screenshots Claude noticed Genie saying 37 min for a dish whose bill
  said 57. Claude found it was reading out the restaurant's fastest dish
  (23 of 73 times in the 23 Dec evals, which never checked this). Genie now
  gets only the time of each dish.


  - 24 Dec: Claude used the live site and found two wrong prices. Genie read
  out a restaurant's lowest price for another dish, and a card showed a
  different dish with the same name. Fixed both, with tests.


  - 24 Dec: in a Hindi reply Genie wrote the dish names in Hindi letters, so
  no cards showed. Claude found it on the live site. Fixed in the prompt.


  - 25 Dec: Claude tested "order my usual" on the live site and Genie added a
  dish I had never ordered. Past orders had no dish names in them, so it
  guessed from the price. Now code works out the usual meal, with tests.


  - 25 Dec: fourth full eval run: 40 of 40 pass, no broken rules, median
  3.0 s, $0.010 per request. Two requests stopped with a server error the
  first time and passed on a second run.


  - 25 Dec: I sent Claude the Vercel log. Gemini was overloaded and stopped
  halfway through a reply. It also called add_allergies, a tool that does
  not exist, so an allergy might not be saved. Claude wrote three tests
  that failed, then the fix. Genie now tries again, and code corrects the
  tool name.
