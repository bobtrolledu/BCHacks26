# Deadstock demo script

A repeatable five-minute walkthrough. Everything runs on the seeded demo data, with no outside systems.

## Before you present

1. Reset the data so every number is in its starting state:

   ```bash
   npm run seed
   ```

2. Start the app and sign in as the manager, `manager@deadstock.demo`. The password is the `DEMO_USER_PASSWORD` value in `.env.local`.

   ```bash
   npm run dev
   ```

3. Optional, if the OpenAI account has credits: run `npm run check:ai`, then `npm run process:all`. This replaces the hand-written demo preferences with AI-extracted ones and enables search by meaning. The demo works without it.
4. Run the search in step 2 once beforehand so the first live run is fast.

## The walkthrough

| # | Where | What to do | What to say |
|---|-------|------------|-------------|
| 1 | **Admin → Overview** | Point at the four action cards, then "Leads requiring attention" and "Best opportunities to contact". | "This is the manager's to-do list, computed live: buyers nobody has called, matches nobody has contacted, and vehicles that have sat for months. Each card opens the page where you deal with it." |
| 2 | **Admin → Insights** | Click the first example: *"Find customers who wanted an AWD performance sedan under $80,000 but never purchased"*. | "A manager asks in plain English. The answer is structured: who, which vehicle, the evidence, and what to do next." Point at "Understood as". |
| 3 | Result list | Click **James Miller**. | "James emailed three months ago. Nobody followed up because we had nothing for him." |
| 4 | **James's profile** | Click the **AWD** or **BMW** preference chip to show the quote. Scroll to the original email in the timeline. | "Every preference links back to his own words. The original message is never altered." |
| 5 | Same page, **Vehicle recommendations** | Show the BMW M340i xDrive score, the reasons and the quoted evidence. | "The M340i arrived three days ago. The match is scored by plain code, not the AI, and every reason cites evidence. He said no SUVs, so he will never be shown one." |
| 6 | Same page | Point at the opportunity status, or open **Customer Intelligence → Matches** and change a status. | "It's now an opportunity assigned to Maya, his salesperson." |
| 7 | **Admin → Inventory** | Find the Hyundai Ioniq 5 (97 days, "Aging"). Click its **buyers** button. | "Aging stock, and here is a customer who asked for exactly this car." |
| 8 | **Admin → Automations** | Click **Run now** on *Dormant lead recovery*. Show the run history. Click it again. | "Follow-up tasks for every dormant customer. Run it twice and it creates nothing new. Nothing is ever sent to a customer without a salesperson." |
| 9 | Optional: **Inventory → Add vehicle** | Add a 2024 Audi S4, sedan, AWD, gas, $71,000. Open the bell as Maya, or check run history. | "A new vehicle arrives and the matching customers are found automatically." |

## Closing line

> Dealerships don't just lose sales because they don't have the right inventory. They lose sales because they forget the right customers. Deadstock gives those opportunities a second life.

## Other things worth showing if asked

- **Contradictions:** Priya Shah first wanted an SUV, then said "only sedans now". Her profile shows the change under "Changed over time", and she is only matched to sedans.
- **Budget rules:** Greg Novak ("could stretch a bit") is shown the $48,500 Tacoma with a warning. Helen Brandt ("hard limit") is not shown it at all.
- **Nothing invented:** Ben Carter said he was "just browsing". His profile has no preferences and he is never matched.
- **Tenant isolation:** `npm run verify:db` signs in as a second dealership and proves it cannot see or change this one's data.
- **Roles:** sign in as `maya@deadstock.demo`. The admin workspace is hidden and blocked.
