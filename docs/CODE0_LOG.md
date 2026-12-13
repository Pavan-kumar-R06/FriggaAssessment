# Code0 development log

> Fill this in with **what you really did** using the Code0 VS Code extension (https://marketplace.visualstudio.com/items?itemName=frigga.code0).
> The assessment wants 3–5 genuine activities: how Code0 helped, what you verified yourself, and the outcome.
> Do not record anything you did not do. Then copy a short version of each entry into the README, section
> "AI development experience (Code0)".
>
> Reviewers are told that AI-generated code you cannot explain will not count, so for every entry write
> down what you **checked and understood**, not only what Code0 produced.

## Entry template

| Field | Notes |
| --- | --- |
| Date / time | |
| Task | The real prompt you gave Code0 |
| Code0's contribution | What it produced or suggested |
| Files affected | |
| What I verified myself | Tests I ran, requests I sent, edge cases I tried, lines I changed |
| Outcome | What you kept, changed or rejected, and why |

## Good tasks for this project (use the ones you really do)

1. **Finish the three `it.todo` tests** in `tests/rides-and-bookings.test.js`
   (late-cancellation fee · driver-cancel refund and goodwill credit · members-only network rides).
   Read `services/wallet.js` and `services/networks.js` first, and copy the pattern of the passing "holds the fare…" test.
   Verify: run `npm test`; temporarily break the rule in the service and confirm your test fails.
2. **Explain a feature** – ask Code0 to walk you through `services/matching.js`, `services/reliability.js` or the waitlist code in
   `routes/bookings.js`, then check its explanation against the code and write it in your own words.
3. **Add one more validation rule** – e.g. limit `ec` (emergency contact) length, or validate trusted-contact phone numbers in
   `routes/users.js`; add a unit test in `tests/services.test.js`.
4. **Debug / refactor** – reproduce a real bug (for example a rare booking edge case), fix it, and add a regression test.
5. **Frontend** – improve one component (loading or error state, mobile layout) and check it against the real API.

## Entries

### Entry 1
(copy the template above and fill it in)
