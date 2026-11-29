# Icarus demo script

A repeatable five-minute walkthrough. Everything runs on the seeded demo data. The vehicles are real listings; the customers and conversations are invented.

## Before you present

1. Reset the data so every number is in its starting state:

   ```bash
   npm run seed
   ```

2. Start the app and sign in as the manager, `manager@icarus.demo`. The password is the `DEMO_USER_PASSWORD` value in `.env.local`.

   ```bash
   npm run dev
   ```

3. Optional, if the OpenAI account has credits: run `npm run check:ai`, then `npm run process:all`. This replaces the hand-written demo preferences with AI-extracted ones and enables search by meaning. The demo works without it.
4. Keep a second browser (or a private window) ready for the customer side.
5. Set `DEMO_ARRIVALS=true` in `.env.local` (and restart `npm run dev`) so Inventory shows the **Demo arrivals** button used in step 8.

## The walkthrough

| # | Where | What to do | What to say |
|---|-------|------------|-------------|
| 1 | **Board** | Drag a lead (for example Ben Carter) from New to Interested. Reload the page. Then choose **Sold** on a card. | "Every open lead, by stage. Moving one is a drag, and it sticks. A sale takes it off the board." |
| 2 | **Insights** | Click an example question; on a card click **Create opportunity**, then **Open opportunity**. | "Ask, and you see who fits which car in stock, why, and the one thing to do next." |
| 2b | **Match map** | James Miller is chosen by default or from the list: show his matches with lines, open **Close but not quite** and **Ruled out**, then switch to **All matches** and click a line. | "The same matches as Insights, as a picture. For one customer you see every car in stock and why it does or doesn't fit; or everyone at once." |
| 3 | **Customers → James Miller** | Click the **AWD** or **Mercedes-Benz** preference chip to show the quote. Scroll to the original email. | "James emailed three months ago. Nothing fit, and he was forgotten. Every preference links back to his own words, and the original message is never altered." |
| 4 | Same page, **Vehicle recommendations** | Show the Mercedes-AMG C 63 score, the reasons and the quoted evidence. | "The match is scored by plain code, not the AI, and every reason cites evidence. He said no SUVs, so he will never be shown one." |
| 5 | **Customer side** (second browser) | Open `/shop`, click **Try an example** to see matches with no account. Click **Create an account to save**, sign up, and save the form that comes pre-filled. Tap **I'm interested** on a vehicle. | "A buyer describes what they want in their own words and sees real stock that fits, with no account. To keep it, they sign up, and what they typed comes with them. One button to raise their hand." |
| 6 | Back in the staff app, **New matches** | Keep **New matches** open before the customer saves the form: their matches appear on their own within seconds, highlighted as new, with the sidebar count and a bell message ("New customer … has N matches in stock"). Open the customer from a card. | "The moment a buyer says what they want, the system matches them against every car in stock, quotes their words as evidence and tells the manager. Nothing was sent to the buyer automatically." |
| 7 | **Inventory** | Filter to aging. Click **Buyers** on a vehicle. | "Aging stock, and the customers who asked for exactly this." |
| 8 | **Inventory → Demo arrivals**, then **New matches** | Click **Add to inventory** on the 2022 BMW M5, then open **New matches**: Rachel Cohen's card appears within seconds ("The 2022 BMW M5 arrived in stock", *Customer was dormant*). Repeat with the Porsche Taycan for **Mei Lin** if there is time. | "Rachel asked for an AWD BMW M5 almost three months ago and went quiet. The moment one arrives, she is matched, the opportunity is saved with her own words as evidence, and the manager is told." |
| 9 | **Insights** | Type your own question. | "A manager asks in plain English; the answer is cards they can act on." |
| 10 | **Automations** | Click **Run now** on *Dormant lead recovery* twice. | "Follow-up tasks for every dormant customer. Run it twice and it creates nothing new." |

A ready-made customer login also exists: `james@icarus.demo`, same password, linked to James Miller.

## Closing line

> Dealerships don't just lose sales because they don't have the right inventory. They lose sales because they forget the right customers. Icarus gives those opportunities a second life.

## Other things worth showing if asked

- **Contradictions:** Priya Shah first wanted an SUV, then said "only convertibles now". Her profile shows the change under "Changed over time", and she is only matched to convertibles.
- **Budget rules:** Greg Novak ("could stretch a bit") is shown the $106,990 Ram TRX with a warning. Helen Brandt ("hard limit" of $100,000) is not shown it at all.
- **Nothing invented:** Ben Carter said he was "just browsing". His profile has no preferences and he is never matched.
- **Tenant isolation:** `npm run verify:db` signs in as a second dealership and proves it cannot see or change this one's data.
- **Manager-only staff:** `maya@icarus.demo` is a former salesperson; signing in is refused. Her customers now belong to the manager, and the emails she wrote still show her name. Sign in as `manager@northside.demo` to see a record from a former salesperson waiting on the Board for a manager to assign it. A customer login sees only the portal.
- **Real inventory:** `npm run scrape:inventory` re-captures the public listing; `scripts/seed/data/inventory.json` shows exactly what was kept.
