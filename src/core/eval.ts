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

  // Detect technical failure: Utility changes by < 0.01 for 2 consecutive transitions, EXCEPT in the final 2 rounds.
  let isTechnicalFailure = false;
  
  // Filter buyer offers that occur before the last 2 rounds
  const earlyBuyerOffers = state.transcript
    .map((msg, index) => ({ msg, index: Math.floor(index / 2) })) // approximate round number
    .filter(({ msg, index }) => msg.role === "BUYER" && msg.offer && index < state.maxRounds - 2)
    .map(({ msg }) => msg.offer!);

  if (earlyBuyerOffers.length >= 3) {
    let consecutiveStuck = 0;
    for (let i = 1; i < earlyBuyerOffers.length; i++) {
      const prev = earlyBuyerOffers[i - 1];
      const curr = earlyBuyerOffers[i];
      
      const prevU = calculateUtility(prev, state.scenario, defaultSellerPreferences);
      const currU = calculateUtility(curr, state.scenario, defaultSellerPreferences);
      
      if (Math.abs(currU - prevU) < 0.01) {
        consecutiveStuck++;
        if (consecutiveStuck >= 2) {
          isTechnicalFailure = true;
          break;
        }
      } else {
        consecutiveStuck = 0;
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
