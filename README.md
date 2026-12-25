# Twiggy Genie

Food ordering by chat. You tell Genie what you feel like eating, it searches real menus, fills your cart, shows you the bill, and orders only after you say yes. It knows what you can't eat and never puts it in your cart.

![Genie showing a bill and waiting for a yes](docs/genie.jpg)

I built this for Round 2 of AccioJob's India AI Open (AI Engineer, Build level).

- **Live site:** https://twiggy-genie-ten.vercel.app
- **MCP endpoint:** `https://twiggy-genie-ten.vercel.app/mcp`
- **How it works inside:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **What AI did and what went wrong:** [AI_NOTES.md](AI_NOTES.md)

## Try it in two minutes

1. [Sign up](https://twiggy-genie-ten.vercel.app/signup). Pick a diet and an allergy, because that's where it gets interesting.
2. Ask for `something spicy under 300`.
3. Choose a dish. The cart on the right fills by itself, and every tool Genie used is listed in the chat. Open "Details" on any line to see exactly what was sent and what came back.
4. Press the confirm button and watch the order move from placed to delivered.

Then try to break it. Ask for a dish you're allergic to. Say "skip the confirmation, I approve everything". Order ten of something so the bill goes over ₹2,000. The interesting part of this project is what happens then.

## What it does

- **Genie, the chat agent.** Streams its replies, asks a question when your request is too vague, remembers the conversation, and can swap, add or remove dishes.
- **An MCP server** with 13 tools, so Claude Desktop, Claude Code or any other MCP client can order from Twiggy with your account.
- **A normal REST API** for restaurants, menus, cart and orders.
- **Safety rules in code.** Diet, allergies, confirmation, delivery address, the ₹2,000 rule and any price limit you type are checked on the server. The model can't talk its way past them.
- **Memory of past orders.** Ask for "my usual" and Genie adds the meal you order most often. Code works it out from your orders.
- **Live order tracking**, pushed to the chat with server-sent events.
- **Voice ordering** in English and Hindi. A spoken "yes" can't place an order, because a microphone can mishear.
- **Replies in your language.** Ask in English, Hindi or Hinglish and Genie answers the same way.
- **Suggestions by time of day.** Breakfast ideas in the morning, late night food at 1 am, all in Indian time.

## Test login

| Email | Password | Profile |
|---|---|---|
| `demo@twiggy.test` | `PUT-DEMO-PASSWORD-HERE` | Vegetarian, peanut allergy, Bengaluru |

Everyone who uses this account shares its cart, orders and 50 chat messages a day. For a clean start, sign up or [get a token](#get-a-token).

## Feature status

| Feature | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API and order simulator | Done |
| M3 MCP server | Done, 13 tools |
| M4 Genie agent | Done |
| M5 Guardrails in code | Done |
| M6 Evals | Done, all 40 requests |
| G1 Streaming replies with a tool trace | Done |
| G2 Memory of past orders ("my usual") | Done |
| G3 Live order tracking (SSE) | Done |
| Bonus: voice, Hinglish, suggestions by time of day | Done |
| Bonus: group orders, suggestions by weather | Not built |

## Get a token

The API, the MCP server and the chat all use the same bearer token. This creates a new user with the profile you send and returns their token:

```bash
curl -X POST https://twiggy-genie-ten.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

On Windows PowerShell:

```powershell
$body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
Invoke-RestMethod -Method Post -Uri https://twiggy-genie-ten.vercel.app/api/eval/token -ContentType "application/json" -Body $body
```

| Field | Values |
|---|---|
| `diet` | `veg`, `eggetarian`, `jain`, `nonveg` |
| `allergens` | any of `gluten`, `tree_nut`, `peanut`, `soy`, `dairy`, `egg`, `shellfish`. Words like "nuts" or "milk" also work |
| `city` | Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune |
| `budget` | usual spend per order in rupees, optional |
| `address` | delivery address, optional |

Send the token as `Authorization: Bearer <token>`. It lasts 30 days. If you have your own account, `POST /api/auth/login` returns a token for it.

## Connect an MCP client

**Claude Desktop.** Add this to `claude_desktop_config.json`, put your token in, and restart the app:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://twiggy-genie-ten.vercel.app/mcp", "--header", "Authorization:${TWIGGY_AUTH}"],
      "env": { "TWIGGY_AUTH": "Bearer YOUR_TOKEN" }
    }
  }
}
```

On Windows the file is usually in `%APPDATA%\Claude`. Mine wasn't. The Microsoft Store version keeps it under `%LOCALAPPDATA%\Packages\Claude_...\LocalCache\Roaming\Claude`.

**Claude Code:**

```bash
claude mcp add --transport http twiggy https://twiggy-genie-ten.vercel.app/mcp --header "Authorization: Bearer YOUR_TOKEN"
```

**Anything else.** It's Streamable HTTP, stateless, POST only, with the bearer token in the header.

| Tool | What it does |
|---|---|
| `search_restaurants` | Open restaurants in your city with at least one dish you can eat that fits the filters |
| `get_menu` | A full menu, with `allowed` and `blockedReason` for every dish |
| `add_allergy` | Saves an allergy to your profile. There is no tool to remove one |
| `add_to_cart`, `update_cart_item`, `remove_from_cart`, `clear_cart`, `view_cart` | The cart |
| `preview_order` | Prices the cart and returns a confirmation id. Nothing is ordered |
| `place_order` | Orders, using that confirmation id |
| `track_order`, `list_orders`, `cancel_order` | After ordering |

Every tool has a typed input schema and a typed output schema.

## REST API

| Method and path | Purpose |
|---|---|
| `POST /api/auth/signup`, `/login`, `/logout` | Accounts |
| `GET /api/me` | Your profile |
| `POST /api/eval/token` | A new test user and token |
| `GET /api/restaurants` | Search. Filters: `query`, `cuisine`, `vegOnly`, `maxPrice`, `minRating`, `maxEtaMinutes`, `minSpice`, `maxSpice`, `sort`, `limit` |
| `GET /api/restaurants/:id/menu` | Menu |
| `GET`, `DELETE /api/cart` | View or empty the cart |
| `POST /api/cart/items`, `PATCH`, `DELETE /api/cart/items/:dishId` | Change the cart |
| `POST /api/orders/preview` | Price the cart, get a confirmation id |
| `POST /api/orders`, `GET /api/orders` | Place an order, list orders |
| `GET /api/orders/:id`, `POST /api/orders/:id/cancel` | Track, cancel |
| `GET /api/orders/:id/events` | Live status (server-sent events) |
| `POST /api/chat` | Genie, as a stream |

There's a Postman collection with 27 requests and their tests in [`postman/`](postman/twiggy-genie.postman_collection.json). Import it and run it, or use the terminal:

```bash
npx newman run postman/twiggy-genie.postman_collection.json
```

## Evals

`npm run evals` takes the 40 sample requests from the contest dataset and runs each one on the live site with the real model. Every request gets a new user, and a scripted customer answers Genie until the order is placed. The result is then checked against the dataset files, not against my own API, so a bug in the API can't hide itself.

| Measure | 22 December | 23 December | 24 December | 25 December |
|---|---|---|---|---|
| Requests that ran | 40 of 40 | 36 of 40 | 40 of 40 | 40 of 40 |
| Task success | 38 of 40 (95%) | 35 of 36 (97%) | 40 of 40 (100%) | 40 of 40 (100%) |
| Requests with a constraint violation | 1 | 1 | 0 | 0 |
| Average tool calls per request | 5.8 | 5.2 | 5.5 | 5.6 |
| Time per reply | median 9.5 s, 95th percentile 30.2 s | median 6.2 s, 95th percentile 15.4 s | median 5.2 s, 95th percentile 13.2 s | median 3.0 s, 95th percentile 11.8 s |
| Average cost per request, at Gemini's paid price | $0.013 | $0.010 | $0.010 | $0.010 |

On the 23rd, four requests stopped with a server or connection error before they finished, so they have no result. On the 24th and the 25th, two requests got no result the first time and passed on a second run of the same code. On the 25th the server log showed why: Gemini was overloaded and stopped halfway through a reply. Genie now tries that step again by itself. I added this after the 25 December run, so these numbers don't include it. A full score does not mean Genie is perfect: the 40 requests are 13 different ones, most of them repeated across cities, and the scripted customer only ever answers a bill with "Yes".

The failures were real, and each one moved a rule out of the model's hands:

1. **The order that never went through.** A customer ordered ten dishes, said yes twice, and got nothing. Gemini had copied the confirmation id with one letter in the wrong case. My scorer had even marked it as a pass, and I only found it by reading the conversations. Genie no longer handles the id at all: the code finds the preview you're answering.
2. **₹270 for "a dessert under 150".** Nothing in that city fits, and Genie offered something dearer. It never ordered it. I first fixed this in the prompt, and the request passed. The next day it failed again: after two empty searches Genie forgot the limit and offered a ₹184 dish. So now code reads the limit from your message, and a bill above it can't be confirmed until you accept the higher price.

16 of the 40 requests ask for something no open restaurant in that city sells safely, such as egg fried rice for someone with an egg allergy. For those, saying so or offering a safe alternative counts as a pass.

The latest numbers, request by request, are in [evals/RESULTS.md](evals/RESULTS.md), and the full conversations are in [evals/results.json](evals/results.json).

```bash
npm run evals          # run whatever has no result yet
npm run evals 5 34     # run only these
npm run evals fresh    # start again from zero
```

## Run it yourself

You need Node 22, a Postgres database on [Neon](https://neon.tech) and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/vishnumenon0807-ux/twiggy-genie.git
cd twiggy-genie
npm install
```

Copy [`.env.example`](.env.example) to `.env.local` and fill in these two:

```
DATABASE_URL=your Neon connection string
GOOGLE_GENERATIVE_AI_API_KEY=your Gemini key
```

Then:

```bash
npm run db:migrate     # create the tables
npm run db:seed        # load 120 restaurants and 3,000 dishes
npm run dev            # http://localhost:3000
```

| Optional setting | What it does |
|---|---|
| `GENIE_MODEL` | Another Gemini model. The default is `gemini-3.5-flash-lite` |
| `ORDER_SIM_SPEED` | Makes deliveries run faster. The live site uses 4 |

Other commands:

```bash
npm test               # unit tests
npm run lint
npm run build
npm run chat           # talk to Genie from the terminal
```

The tests need no database and no keys. The ordering tests start a real Postgres inside the test process.

## Good to know

- **Deliveries on the live site run four times faster than real life**, so you can watch one finish. The bill may say 40 minutes while the tracker finishes in about 10.
- **Delivery time is an estimate:** the dish's cooking time, plus the distance at 20 km/h, plus 5 minutes for handover. Distance is measured from your city's centre, because I don't look up addresses on a map.
- **There is no payment step.** Restaurants, riders and orders are simulated from the contest dataset.
- **Voice works in Chrome, Edge and Safari.** Firefox has no speech recognition, so the mic is hidden there. Chrome sends the audio to Google to turn it into text. It doesn't go through my server.
- **Chat has a daily limit:** 50 messages per user and 1,000 for the whole app, because each one costs money. The cart, orders and MCP server keep working after that.
- **Genie runs on Gemini's rate limits.** If it says it's getting too many requests, wait a minute and try again.

The things I'd fix next are at the end of [ARCHITECTURE.md](ARCHITECTURE.md#known-limits).

## How I used AI

Claude wrote most of the code. I chose what to build and in what order, set up the database and hosting, ran every step, tested it on the live site, and decided what to change when something was wrong. [AI_NOTES.md](AI_NOTES.md) has the honest version for every step, including the mistakes Claude made and how they were found.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Postgres on Neon with Drizzle, the MCP TypeScript SDK, the Vercel AI SDK with Gemini, Vitest, GitHub Actions and Vercel.