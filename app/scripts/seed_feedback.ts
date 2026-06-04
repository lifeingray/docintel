// Seeds simulated "collected production feedback": natural-language tickets with correct
// labels, as if users/agents had rated the agent's routing over time. Deliberately distinct
// from the eval golden set (which stays held out). 👍 confirms a correct route; 👎 carries a
// correction. Emphasis on the DELIVERY/ORDER confusion the eval surfaced. Run: tsx scripts/seed_feedback.ts
const BASE = "http://localhost:3000/api/feedback";

// [ticket, correctLabel, modelSaid] — if modelSaid !== correctLabel it's a 👎 + correction.
const SEED: [string, string, string][] = [
  // DELIVERY — "where is it / tracking" (the failure mode: often mis-sent to ORDER)
  ["Hey, my package still hasn't shown up and the tracking page won't load", "DELIVERY", "ORDER"],
  ["It's been two weeks and I still haven't received my order, where is it?", "DELIVERY", "ORDER"],
  ["The tracking number you sent me isn't updating at all", "DELIVERY", "DELIVERY"],
  ["Can you tell me where my shipment is right now?", "DELIVERY", "DELIVERY"],
  ["My order shows delivered but I never got the package", "DELIVERY", "ORDER"],
  ["How do I track the status of my delivery?", "DELIVERY", "DELIVERY"],
  // ORDER — placing / changing an order (failure mode: mis-sent to ACCOUNT)
  ["I'd like some help placing an order for the first time", "ORDER", "ACCOUNT"],
  ["Can I add an item to an order I already placed?", "ORDER", "ORDER"],
  ["I have a question about an order I want to make", "ORDER", "ACCOUNT"],
  ["How do I modify the order I just submitted?", "ORDER", "ORDER"],
  ["I need assistance ordering a product from your store", "ORDER", "ORDER"],
  ["Quick question about how ordering works on your site", "ORDER", "ORDER"],
  // ACCOUNT
  ["I want to set up a new account for our company", "ACCOUNT", "ACCOUNT"],
  ["How do I close my account permanently?", "ACCOUNT", "ACCOUNT"],
  ["Can I change the email address on my account?", "ACCOUNT", "ACCOUNT"],
  // PAYMENT
  ["My payment didn't go through, the card was rejected", "PAYMENT", "PAYMENT"],
  ["Why does it say my payment method is invalid?", "PAYMENT", "PAYMENT"],
  // INVOICE
  ["I need a receipt for the purchase I made last month", "INVOICE", "INVOICE"],
  ["Where can I download my billing invoice?", "INVOICE", "INVOICE"],
  // REFUND
  ["I returned the item, when do I get my money back?", "REFUND", "REFUND"],
  ["I'd like a refund because the product was damaged", "REFUND", "REFUND"],
  // SUBSCRIPTION
  ["How do I switch my plan from monthly to annual?", "SUBSCRIPTION", "SUBSCRIPTION"],
  ["I want to change my subscription tier", "SUBSCRIPTION", "SUBSCRIPTION"],
  // CONTACT
  ["Is there a phone number where I can talk to someone?", "CONTACT", "CONTACT"],
  ["How do I reach customer support directly?", "CONTACT", "CONTACT"],
  // FEEDBACK
  ["I want to share some thoughts about my experience", "FEEDBACK", "FEEDBACK"],
  ["Where can I leave a review or complaint?", "FEEDBACK", "FEEDBACK"],
  // SHIPPING (= shipping address)
  ["I need to update the delivery address for my account", "SHIPPING", "SHIPPING"],
  ["Can I change where my orders get shipped to?", "SHIPPING", "SHIPPING"],
  // CANCEL (= cancellation fee)
  ["Is there a charge if I cancel my order?", "CANCEL", "CANCEL"],
  ["What penalty applies for cancelling?", "CANCEL", "CANCEL"],
];

async function main() {
  let up = 0, down = 0;
  for (const [text, correct, said] of SEED) {
    const rating = said === correct ? "up" : "down";
    const correction = rating === "down" ? { label: correct } : undefined;
    await fetch(BASE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "triage", rating, provider: "ollama", input: text, output: said, correction }),
    });
    rating === "up" ? up++ : down++;
  }
  console.log(`Seeded ${SEED.length} triage feedback events (${up} 👍, ${down} 👎 with corrections).`);
}

main();
