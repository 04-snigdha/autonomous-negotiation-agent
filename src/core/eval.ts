import { NegotiationState } from "./engine";
import { calculateUtility, defaultBuyerPreferences, defaultSellerPreferences } from "./utility";
import { calculateNashBargainingSolution } from "./nash";

export interface EvalResult {
  buyerValueCaptured: number;
  nashBaseline: number;
  valueRatio: number; // captured / baseline
  roundsTaken: number;
  isAgreement: boolean;
}

export function evaluateNegotiation(state: NegotiationState): EvalResult {
  const nash = calculateNashBargainingSolution(
    state.scenario,
    defaultBuyerPreferences,
    defaultSellerPreferences,
    0.4, // buyer walkaway
    0.4  // seller walkaway
  );

  const nashBaseline = nash ? nash.buyerUtility : 0;

  if (state.status === "AGREEMENT_REACHED" && state.finalOffer) {
    const buyerValue = calculateUtility(state.finalOffer, state.scenario, defaultBuyerPreferences);
    return {
      buyerValueCaptured: buyerValue,
      nashBaseline,
      valueRatio: nashBaseline > 0 ? buyerValue / nashBaseline : 0,
      roundsTaken: state.currentRound + 1,
      isAgreement: true,
    };
  } else {
    return {
      buyerValueCaptured: 0,
      nashBaseline,
      valueRatio: 0,
      roundsTaken: state.currentRound + 1,
      isAgreement: false,
    };
  }
}

// Scaffolding for the self-reflective playbook update
export async function generatePlaybookUpdate(
  state: NegotiationState,
  evalResult: EvalResult,
  currentPlaybook: string
): Promise<string> {
  // Real implementation calls Claude Sonnet/Opus with the transcript, eval result, and current playbook
  // It asks the LLM: "Where did you concede too early? What tactic worked? Update the playbook."

  const simulatedUpdate = `
# Negotiation Playbook

## Base Strategy
Always aim for max utility initially.

## Evolving Insights
- The counterparty starts with extreme offers and concedes slowly.
- We achieved a value ratio of ${(evalResult.valueRatio * 100).toFixed(1)}% in the last run.
- Lesson: Do not accept the first counter-offer. Hold out until round 5 before making major concessions on price.
`;

  return simulatedUpdate.trim();
}
