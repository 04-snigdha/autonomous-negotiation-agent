import { Scenario } from "./scenario";
import { Offer, AgentPreferences, calculateUtility } from "./utility";

export function* generateAllOffers(scenario: Scenario): Generator<Offer> {
  const issueKeys = scenario.issues.map((i) => i.id);
  const issueValues: Record<string, number[]> = {};

  for (const issue of scenario.issues) {
    const values: number[] = [];
    for (let v = issue.min; v <= issue.max; v += issue.step) {
      values.push(v);
    }
    issueValues[issue.id] = values;
  }

  function* helper(index: number, currentOffer: Offer): Generator<Offer> {
    if (index === issueKeys.length) {
      yield { ...currentOffer };
      return;
    }

    const key = issueKeys[index];
    for (const val of issueValues[key]) {
      currentOffer[key] = val;
      yield* helper(index + 1, currentOffer);
    }
  }

  yield* helper(0, {});
}

export function calculateNashBargainingSolution(
  scenario: Scenario,
  buyerPrefs: AgentPreferences,
  sellerPrefs: AgentPreferences,
  buyerWalkawayUtility: number = 0,
  sellerWalkawayUtility: number = 0
): { offer: Offer; maxProduct: number; buyerUtility: number; sellerUtility: number } | null {
  
  let bestOffer: Offer | null = null;
  let maxProduct = -1;
  let bestBuyerU = 0;
  let bestSellerU = 0;

  for (const offer of generateAllOffers(scenario)) {
    const buyerU = calculateUtility(offer, scenario, buyerPrefs);
    const sellerU = calculateUtility(offer, scenario, sellerPrefs);

    if (buyerU >= buyerWalkawayUtility && sellerU >= sellerWalkawayUtility) {
      const product = (buyerU - buyerWalkawayUtility) * (sellerU - sellerWalkawayUtility);
      if (product > maxProduct) {
        maxProduct = product;
        bestOffer = offer;
        bestBuyerU = buyerU;
        bestSellerU = sellerU;
      }
    }
  }

  if (bestOffer === null) return null;

  return {
    offer: bestOffer,
    maxProduct,
    buyerUtility: bestBuyerU,
    sellerUtility: bestSellerU,
  };
}
