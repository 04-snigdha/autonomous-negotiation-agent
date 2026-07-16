import { generateRandomScenario } from "./src/core/scenario";
import { generateRandomPreferences } from "./src/core/utility";
import { calculateNashBargainingSolution } from "./src/core/nash";

function runCheck(index: number) {
  const scenario = generateRandomScenario();
  const buyerPrefs = generateRandomPreferences("BUYER");
  const sellerPrefs = generateRandomPreferences("SELLER");

  console.log(`\n=== SCENARIO ${index} ===`);
  console.log(`Bounds: Price [${scenario.issues[0].min}, ${scenario.issues[0].max}], Length [${scenario.issues[1].min}, ${scenario.issues[1].max}], SLA [${scenario.issues[2].min}, ${scenario.issues[2].max}], Terms [${scenario.issues[3].min}, ${scenario.issues[3].max}]`);
  console.log(`Buyer Weights : Price ${(buyerPrefs.weights.price*100).toFixed(0)}%, Length ${(buyerPrefs.weights.contractLength*100).toFixed(0)}%, SLA ${(buyerPrefs.weights.sla*100).toFixed(0)}%, Terms ${(buyerPrefs.weights.paymentTerms*100).toFixed(0)}%`);
  console.log(`Seller Weights: Price ${(sellerPrefs.weights.price*100).toFixed(0)}%, Length ${(sellerPrefs.weights.contractLength*100).toFixed(0)}%, SLA ${(sellerPrefs.weights.sla*100).toFixed(0)}%, Terms ${(sellerPrefs.weights.paymentTerms*100).toFixed(0)}%`);

  const start = Date.now();
  const nash = calculateNashBargainingSolution(scenario, buyerPrefs, sellerPrefs, 0.4, 0.4);
  const time = Date.now() - start;

  if (nash) {
    console.log(`Nash Solution found in ${time}ms`);
    console.log(`  Offer: ${JSON.stringify(nash.offer)}`);
    console.log(`  Buyer Utility: ${nash.buyerUtility.toFixed(4)}`);
    console.log(`  Seller Utility: ${nash.sellerUtility.toFixed(4)}`);
    console.log(`  Max Product: ${nash.maxProduct.toFixed(4)}`);
  } else {
    console.log(`No Nash Solution found (no offer exceeds 0.4 for both) in ${time}ms.`);
  }
}

for (let i = 1; i <= 4; i++) {
  runCheck(i);
}
