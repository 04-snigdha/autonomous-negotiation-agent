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

export const defaultBuyerPreferences: AgentPreferences = {
  weights: {
    price: 0.6,
    contractLength: 0.1,
    sla: 0.15,
    paymentTerms: 0.15,
  },
  directions: {
    price: -1, // prefers lower price
    contractLength: -1, // prefers shorter commitment (flexibility)
    sla: -1, // prefers lower response time (faster support)
    paymentTerms: 1, // prefers higher net terms (pay later)
  },
};

export const defaultSellerPreferences: AgentPreferences = {
  weights: {
    price: 0.4,
    contractLength: 0.3,
    sla: 0.15,
    paymentTerms: 0.15,
  },
  directions: {
    price: 1, // prefers higher price
    contractLength: 1, // prefers longer commitment
    sla: 1, // prefers higher response time (less strict)
    paymentTerms: -1, // prefers lower net terms (get paid faster)
  },
};
