# The jar

What Top Up Jar is and does, as the owner decided in a design session on 2026-12-29 that started from his note of 2026-12-25. Each line is a decision; a later decision that changes one gets its own numbered file and says which line it replaces.

The words used here are defined in `GLOSSARY.md`.

## What it is

- A service of its own at `topupjar.com` that holds AI credits. A person buys them once and spends them in any app connected to their jar. No app holds a balance.
- It takes the place of a subscription in each app.
- Each app keeps its own free allowance and spends that first. A person with no jar loses nothing.
- If the jar cannot be reached, paid use stops and free use carries on.

## AI credits

- One AI credit is one US cent of price to the buyer. Amounts are whole numbers.
- The unit is always written "AI credits", with "AI" in front.
- AI credits never expire, and no fee is ever taken from a balance.
- A jar holds at most 10,000 AI credits ($100). A purchase or transfer that would pass that is refused.
- A balance never goes below zero.

## The person and the jar

- A person owns a jar. The jar has no concept of a household.
- A person signs in with Google or with a link sent by email. There are no passwords.
- The same verified email address is the same jar, whichever way the person came in.
- The account is kept separable from the jar's money, so that it can later become one account for every app (see "Later").
- A person can delete their jar at any balance, after a plain warning that the remaining AI credits are lost. Personal details are removed. The entries stay with the person's identity stripped, so that what was sold still adds up.
- The jar sends one kind of mail: the sign-in link. Everything else shows in the history on the site.

## Buying

- AI credits are sold on the jar's website by Stripe Checkout, in three packs: $5 for 500, $10 for 1,000, $25 for 2,500. There is no bonus for a larger pack.
- US dollars only, and only to a card with a US billing address.
- Every purchase is a fresh checkout. The jar stores no card and no payment details, and nothing is charged without the person pressing Buy.
- Each purchase records where it came from. Every AI credit is spendable in every app. A setting can limit the AI credits from one source to the app that sold them; it is off, and is turned on only when the owner says so. When it is on, the limited AI credits are spent first.
- An iPhone app neither sells nor spends AI credits until that app sells them by in-app purchase. No iPhone app shows a link to buy on the web.
- Stripe runs in test mode until the owner decides to take real payments.

## Connecting an app

- An app is added by the owner by hand: a name shown on the approval screen, the address it may return to, and a secret its server holds. Apps cannot register themselves.
- In the app, the person presses Connect and is sent to the jar. They sign in and see what the app asks for, with Approve and Cancel. On approval the app's server exchanges a one-time code for a connection token. The jar stores only the token's hash.
- A connection can do three things: read the balance, make a hold, and charge or give back its own holds. It cannot see purchases, other apps' spending or the person's email, and cannot buy or transfer.
- The app receives a random id for the person that is different for each app and never changes.
- A connection lasts until it is ended, from the jar's website or from the app.
- A jar can be connected to many apps. One account in an app connects to one jar at a time.
- Only the person who connected spends. Nobody else in their household in that app draws on the jar.

## Spending

- The app makes a hold for an amount before the AI is asked, charges it when the answer arrives, and gives it back on failure. Each request carries an id, so a request sent twice is done once.
- The app names the amount. It may charge that amount or less, never more; the rest returns to the person.
- Each app has a largest amount for one hold, set by the owner.
- A hold that is neither charged nor given back is given back after 10 minutes. A charge that arrives after that is refused.
- A hold larger than the balance is refused.
- When the AI may have been paid for but gave no answer, the hold is given back.
- A paid use just happens once the jar is connected. The app shows the price on the button before it is pressed whenever the free allowance is used up.
- The jar reports AI credits spent in each app in each month.

## Transfers

- A person can transfer AI credits to another person on the jar's website. No app offers it.
- Only AI credits bought on the website can be transferred, and only once the purchase is 30 days old. AI credits bought by in-app purchase and granted AI credits are never transferable.
- The receiver must already have a jar, and is named by its email address.
- A transfer is final. It is refused if it would take the receiver past the most a jar holds. Both people see it in their history.
- A jar can send at most 2,500 AI credits ($25) in any 30 days. There is no fee.
- The jar is never marketed as a gift.

## Refunds and disputes

- When a payment is refunded or disputed, the jar removes what is left of that purchase's AI credits and records the rest as owed. The balance does not go below zero.
- A jar that owes cannot buy again until the owner clears it.
- The terms promise no refunds.

## Grants

- The owner can grant AI credits to a jar by hand. A grant is marked as not purchased, is never transferable and is never counted as revenue. No app can grant.

## Running it

- An admin page on the website, open only to the addresses in `ADMIN_EMAILS`, does four things: add an app, grant AI credits, show what is owed, and show AI credits spent per app per month.

## The first app

- Fork This Recipe is connected first, on its website. Its free allowance is spent first, then the jar: 1 AI credit for a use, 3 for a recreation that searches. The prices are a setting in that app.
- When the free allowance runs out on its website, the message offers "Use AI credits". Its iPhone build is unchanged.
- A paid use skips the member's allowance and does not count toward the cap on free uses. It still counts toward the site's daily cap and the hourly limits.

## Later, each as its own issue

- A balance owned by a household.
- In-app purchase, one app at a time.
- Automatic top-up.
- A marketplace where other makers' apps can connect.
- A move from SQLite to Postgres.
- Connecting Snap and Log and PlannedPlates.
- One account for every app, built on the jar's account. It has its own design session before anything is built.
- What must be known before real payments: US sales tax on AI credits, the law on transfers between people, and the limits Stripe places on credits a seller issues.
