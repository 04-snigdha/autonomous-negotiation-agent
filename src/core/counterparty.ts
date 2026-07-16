import { Scenario } from "./scenario";
import { Offer, AgentPreferences, calculateUtility } from "./utility";
import { generateAllOffers } from "./nash";

export class RuleBasedCounterparty {
  scenario: Scenario;
  preferences: AgentPreferences;
  buyerPreferences: AgentPreferences;
  maxRounds: number;
  beta: number;
  minUtility: number;
  maxUtility: number;
  allOffers: Offer[];
  offerUtilities: { offer: Offer; myU: number; theirU: number }[];

  constructor(
    scenario: Scenario,
    preferences: AgentPreferences,
    buyerPreferences: AgentPreferences,
    maxRounds: number = 10,
    beta: number = 2.0, // Boulware > 1, Conceder < 1, Linear = 1
    minUtility: number = 0.4
  ) {
    this.scenario = scenario;
    this.preferences = preferences;
    this.buyerPreferences = buyerPreferences;
    this.maxRounds = maxRounds;
    this.beta = beta;
    this.minUtility = minUtility;
    this.maxUtility = 1.0;
    
    this.allOffers = Array.from(generateAllOffers(scenario));
    this.offerUtilities = this.allOffers.map(offer => ({
      offer,
      myU: calculateUtility(offer, scenario, preferences),
      theirU: calculateUtility(offer, scenario, buyerPreferences)
    }));

    // Find actual max utility possible for seller
    this.maxUtility = Math.max(...this.offerUtilities.map(o => o.myU));
  }

  // Calculate target utility for the current round (0-indexed)
  getTargetUtility(currentRound: number): number {
    if (currentRound >= this.maxRounds) return this.minUtility;
    const timeFraction = currentRound / (this.maxRounds - 1);
    const concession = (this.maxUtility - this.minUtility) * Math.pow(timeFraction, this.beta);
    return this.maxUtility - concession;
  }

  generateOffer(currentRound: number): Offer {
    const targetU = this.getTargetUtility(currentRound);

    // Filter offers that give us AT LEAST the target utility
    let validOffers = this.offerUtilities.filter(o => o.myU >= targetU);

    // If no offers meet the target (rare, only if target > maxUtility), take the best we have
    if (validOffers.length === 0) {
      validOffers = this.offerUtilities.sort((a, b) => b.myU - a.myU);
    }

    // Among valid offers, find the ones closest to our target utility (to not concede more than necessary)
    // Actually, we can just sort by (myU - targetU) ascending, but we also want to maximize theirU to reach agreement faster.
    // Let's sort by:
    // 1. myU >= targetU (already filtered)
    // 2. Maximize theirU
    validOffers.sort((a, b) => {
      // First try to maximize their utility to find a mutually agreeable point on the pareto frontier
      return b.theirU - a.theirU;
    });

    // To prevent being totally predictable, pick among the top few that maximize theirU
    const topOffers = validOffers.slice(0, 3);
    const selected = topOffers[Math.floor(Math.random() * topOffers.length)];

    return selected.offer;
  }

  evaluateOffer(offer: Offer, currentRound: number): "ACCEPT" | "REJECT" {
    const myU = calculateUtility(offer, this.scenario, this.preferences);
    const targetU = this.getTargetUtility(currentRound);

    // If their offer is better or equal to what we would ask for in this round, accept it.
    // Alternatively, if their offer is above our absolute walkaway point and we are in the last round.
    if (myU >= targetU) {
      return "ACCEPT";
    }

    if (currentRound === this.maxRounds - 1 && myU >= this.minUtility) {
      return "ACCEPT"; // Accept anything above walkaway in the final round
    }

    return "REJECT";
  }
}
