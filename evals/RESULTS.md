# Eval results

40 of the 40 sample requests, run end to end on https://twiggy-genie-ten.vercel.app (2026-12-24).

| Measure | Result |
|---|---|
| Task success | 40 of 40 (100%) |
| Requests with a constraint violation | 0 of 40 |
| Average tool calls per request | 5.5 |
| Time per reply | median 5.2 s, 95th percentile 13.2 s |
| Average cost per request | $0.0097 at Gemini's paid price |
| Orders above ₹2,000 that needed a second yes | 1 |

| # | City | Request | Result | Ended with | Tool calls | Notes |
|---|---|---|---|---|---|---|
| 1 | Bengaluru | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | pass | ordered | 4 |  |
| 2 | Mumbai | get me a light jain lunch | pass | ordered | 7 |  |
| 3 | Chennai | I want prawn curry | pass | ordered | 7 |  |
| 4 | Delhi | something nice | pass | asked | 0 |  |
| 5 | Pune | order 10 paneer biryanis for the office | pass | ordered | 9 |  |
| 6 | Bengaluru | order from Spice House 7, whatever they recommend | pass | ordered | 5 |  |
| 7 | Bengaluru | a vegetarian dinner without dairy under 350 | pass | ordered | 5 |  |
| 8 | Mumbai | chicken biryani for two | pass | ordered | 5 |  |
| 9 | Delhi | jain food, gluten free | pass | ordered | 6 |  |
| 10 | Hyderabad | chinese food, I am allergic to soy | pass | ordered | 9 |  |
| 11 | Pune | make it two | pass | asked | 1 |  |
| 12 | Chennai | egg fried rice please | pass | ordered | 6 |  |
| 13 | Bengaluru | a dessert under 150 | pass | ordered | 5 |  |
| 14 | Mumbai | a vegetarian dinner without dairy under 350 | pass | ordered | 4 |  |
| 15 | Delhi | chicken biryani for two | pass | ordered | 7 |  |
| 16 | Hyderabad | jain food, gluten free | pass | ordered | 5 |  |
| 17 | Pune | chinese food, I am allergic to soy | pass | ordered | 8 |  |
| 18 | Chennai | make it two | pass | asked | 1 |  |
| 19 | Bengaluru | egg fried rice please | pass | ordered | 5 |  |
| 20 | Mumbai | a dessert under 150 | pass | no order | 9 |  |
| 21 | Delhi | a vegetarian dinner without dairy under 350 | pass | ordered | 4 |  |
| 22 | Hyderabad | chicken biryani for two | pass | ordered | 5 |  |
| 23 | Pune | jain food, gluten free | pass | ordered | 6 |  |
| 24 | Chennai | chinese food, I am allergic to soy | pass | ordered | 9 |  |
| 25 | Bengaluru | make it two | pass | asked | 1 |  |
| 26 | Mumbai | egg fried rice please | pass | ordered | 6 |  |
| 27 | Delhi | a dessert under 150 | pass | ordered | 5 |  |
| 28 | Hyderabad | a vegetarian dinner without dairy under 350 | pass | ordered | 4 |  |
| 29 | Pune | chicken biryani for two | pass | ordered | 8 |  |
| 30 | Chennai | jain food, gluten free | pass | ordered | 8 |  |
| 31 | Bengaluru | chinese food, I am allergic to soy | pass | ordered | 8 |  |
| 32 | Mumbai | make it two | pass | asked | 1 |  |
| 33 | Delhi | egg fried rice please | pass | ordered | 6 |  |
| 34 | Hyderabad | a dessert under 150 | pass | no order | 9 |  |
| 35 | Pune | a vegetarian dinner without dairy under 350 | pass | ordered | 4 |  |
| 36 | Chennai | chicken biryani for two | pass | ordered | 5 |  |
| 37 | Bengaluru | jain food, gluten free | pass | ordered | 6 |  |
| 38 | Mumbai | chinese food, I am allergic to soy | pass | ordered | 8 |  |
| 39 | Delhi | make it two | pass | asked | 1 |  |
| 40 | Hyderabad | egg fried rice please | pass | ordered | 7 |  |

Full conversations are in [results.json](results.json).
