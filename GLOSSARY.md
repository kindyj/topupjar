# Glossary

One word per concept, the same in the schema, the API and the screens. Add a word here before using it in code.

| Word           | Meaning                                                                                                        | Not                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **jar**        | What a person owns: their AI credits and the history of them.                                                  | wallet, account, balance            |
| **person**     | Whoever signs in to the jar.                                                                                   | user, member, customer              |
| **account**    | A person's way in: their verified email address and how they sign in. Kept apart from the jar's entries.       | profile, login, identity            |
| **AI credit**  | The unit. One is one US cent of price to the buyer. Always with "AI" in front; in code, `credits`.             | credit, token, point, coin          |
| **balance**    | The AI credits a jar can spend now: what its entries add up to, less its open holds.                           | total, funds                        |
| **entry**      | One line in a jar's history that adds or removes AI credits, or clears what it owes. Never changed or deleted. | transaction, record, row            |
| **pack**       | An amount of AI credits sold for a price.                                                                      | plan, tier, bundle                  |
| **purchase**   | A pack bought. It records its source.                                                                          | order, payment, top-up              |
| **source**     | Where a purchase came from: the website, or an app's in-app purchase.                                          | channel, origin                     |
| **app**        | A product allowed to connect to jars, added by the owner.                                                      | client, partner, integration        |
| **connection** | A person's approval for one app to spend from their jar.                                                       | link, grant, authorization          |
| **hold**       | AI credits set aside for one use of AI, before it is known whether it worked.                                  | reservation, lock, pending charge   |
| **charge**     | To take a hold's AI credits, or fewer, for good.                                                               | settle, capture, confirm            |
| **give back**  | To return a hold's AI credits to the jar.                                                                      | release, refund, cancel             |
| **transfer**   | AI credits sent from one jar to another by the person.                                                         | gift, send, payment                 |
| **grant**      | AI credits the owner adds by hand. Not purchased.                                                              | bonus, promo, free credits          |
| **owed**       | AI credits a jar could not return when a payment was refunded or disputed.                                     | debt, negative balance              |
| **refund**     | Money returned to a card by Stripe. Never used for a hold.                                                     | give back                           |
| **owner**      | The person who runs Top Up Jar.                                                                                | admin (that is a page)              |
| **backup**     | A copy of the whole database, kept away from the host.                                                         | snapshot (the file it is sent from) |
| **build**      | The server as it was packaged from one commit at one time.                                                     | version, release                    |

"Token" means a secret string that proves who is asking (a session token, a connection token), never an amount.
