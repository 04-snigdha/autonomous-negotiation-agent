import { Issue, Scenario } from "./scenario";

export type Offer = Record<string, number>;

export interface AgentPreferences {
  weights: Record<string, number>; // Must sum to 1
  // For each issue, whether the agent prefers the min value or the max value
  // 1 = prefers max, -1 = prefers min
  directions: Record<string, 1 | -1>;
}

export function calculateUtility(
  offer: Offer,
  scenario: Scenario,
  preferences: AgentPreferences
): number {
  let totalUtility = 0;

  for (const issue of scenario.issues) {
    const value = offer[issue.id];
    if (value === undefined) continue;

    const weight = preferences.weights[issue.id] || 0;
    const direction = preferences.directions[issue.id] || 1;

    let normalized = 0;
    const range = issue.max - issue.min;
    if (range !== 0) {
      if (direction === 1) {
        normalized = (value - issue.min) / range;
      } else {
        normalized = (issue.max - value) / range;
      }
    } else {
      normalized = 1;
    }

    // Clamp between 0 and 1 just in case of out of bounds offers
    normalized = Math.max(0, Math.min(1, normalized));

    totalUtility += weight * normalized;
  }

  return totalUtility;
}

export function generateRandomPreferences(role: "BUYER" | "SELLER"): AgentPreferences {
  let w1 = Math.random() * 0.5 + 0.1;
  let w2 = Math.random() * 0.5 + 0.1;
  let w3 = Math.random() * 0.5 + 0.1;
  let w4 = Math.random() * 0.5 + 0.1;
  
  w1 += 0.5; // Price is generally most important

  const total = w1 + w2 + w3 + w4;
  
  return {
    weights: {
      price: w1 / total,
      contractLength: w2 / total,
      sla: w3 / total,
      paymentTerms: w4 / total,
    },
    directions: role === "BUYER" ? {
      price: -1,
      contractLength: -1,
      sla: -1,
      paymentTerms: 1,
    } : {
      price: 1,
      contractLength: 1,
      sla: 1,
      paymentTerms: -1,
    }
  };
}

export const defaultBuyerPreferences: AgentPreferences = generateRandomPreferences("BUYER");
export const defaultSellerPreferences: AgentPreferences = generateRandomPreferences("SELLER");
