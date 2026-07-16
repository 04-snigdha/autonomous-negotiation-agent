import { NegotiationState } from "./engine";
import { calculateUtility, defaultBuyerPreferences, defaultSellerPreferences } from "./utility";
import { calculateNashBargainingSolution } from "./nash";

export interface EvalResult {
  buyerValueCaptured: number;
  nashBaseline: number;
  valueRatio: number; // captured / baseline
  roundsTaken: number;
  isAgreement: boolean;
  isTechnicalFailure: boolean;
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

  // Detect technical failure: identical offers from buyer for 2+ consecutive rounds
  let isTechnicalFailure = false;
  const buyerOffers = state.transcript
    .filter(msg => msg.role === "BUYER" && msg.offer)
    .map(msg => msg.offer!);
    
  if (buyerOffers.length >= 2) {
    let consecutiveIdentical = 0;
    for (let i = 1; i < buyerOffers.length; i++) {
      const prev = buyerOffers[i - 1];
      const curr = buyerOffers[i];
      const isIdentical = Object.keys(curr).every(k => curr[k] === prev[k]);
      if (isIdentical) {
        consecutiveIdentical++;
        if (consecutiveIdentical >= 2) { // 3 identical offers in a row (2 pairs)
          isTechnicalFailure = true;
          break;
        }
      } else {
        consecutiveIdentical = 0;
      }
    }
  }

  if (state.status === "AGREEMENT_REACHED" && state.finalOffer && !isTechnicalFailure) {
    const buyerValue = calculateUtility(state.finalOffer, state.scenario, defaultBuyerPreferences);
    return {
      buyerValueCaptured: buyerValue,
      nashBaseline,
      valueRatio: nashBaseline > 0 ? buyerValue / nashBaseline : 0,
      roundsTaken: state.currentRound + 1,
      isAgreement: true,
      isTechnicalFailure: false,
    };
  } else {
    return {
      buyerValueCaptured: 0,
      nashBaseline,
      valueRatio: 0,
      roundsTaken: state.currentRound + 1,
      isAgreement: false,
      isTechnicalFailure,
    };
  }
}

// Scaffolding for the self-reflective playbook update
import { Anthropic } from "@anthropic-ai/sdk";

export async function generatePlaybookUpdate(
  state: NegotiationState,
  evalResult: EvalResult,
  currentPlaybook: string
): Promise<string> {
  if (evalResult.isTechnicalFailure) {
    return currentPlaybook; // Do not draw lessons from a broken run
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is missing in the environment. Please provide it to run the real playbook generation.");
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const prompt = `You are an expert negotiator reflecting on a recent simulation to update your playbook.
Here was the transcript:
${state.transcript.map(m => `${m.role}: ${m.content} ${m.offer ? JSON.stringify(m.offer) : ""}`).join("\n")}

We achieved a value ratio of ${(evalResult.valueRatio * 100).toFixed(1)}% against the Nash baseline.
Status: ${state.status}
Rounds taken: ${evalResult.roundsTaken} out of ${state.maxRounds}

Here is your CURRENT playbook:
${currentPlaybook}

Please provide an UPDATED playbook. It should be concise and formatted in Markdown. Remove strategies that didn't work and add new insights derived specifically from this transcript.`;

  const response = await anthropic.messages.create({
    model: "claude-3-5-sonnet-20240620",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }]
  });

  return (response.content[0] as any).text.trim();
}
