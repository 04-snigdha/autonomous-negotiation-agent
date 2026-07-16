import { Scenario, VendorContractScenario } from "./scenario";
import { Offer, AgentPreferences, defaultBuyerPreferences, defaultSellerPreferences } from "./utility";
import { RuleBasedCounterparty } from "./counterparty";

export type NegotiationRole = "BUYER" | "SELLER";

export interface Message {
  role: NegotiationRole;
  content: string;
  offer?: Offer;
  action: "PROPOSE" | "ACCEPT" | "WALK_AWAY";
}

export interface NegotiationState {
  scenario: Scenario;
  maxRounds: number;
  currentRound: number;
  transcript: Message[];
  status: "IN_PROGRESS" | "AGREEMENT_REACHED" | "WALKED_AWAY" | "TIMEOUT";
  finalOffer?: Offer;
}

export class LLMBuyerAgent {
  scenario: Scenario;
  preferences: AgentPreferences;

  constructor(scenario: Scenario, preferences: AgentPreferences) {
    this.scenario = scenario;
    this.preferences = preferences;
  }

  // Real implementation will call an LLM API endpoint (e.g., /api/chat)
  async generateResponse(state: NegotiationState, playbook: string): Promise<Message> {
    const roundsRemaining = state.maxRounds - state.currentRound - 1;
    const lastSellerMessage = state.transcript.filter(m => m.role === "SELLER").pop();
    const lastSellerOffer = lastSellerMessage?.offer;

    // --- PROMPT CONSTRUCTION SCAFFOLDING ---
    // The actual LLM prompt will include:
    // 1. The full sequence of prior offers from both sides (state.transcript)
    // 2. Round context: `We are in round ${state.currentRound + 1} of ${state.maxRounds}. ${roundsRemaining} rounds remaining.`
    // 3. The seller's most recent offer explicitly called out: `${JSON.stringify(lastSellerOffer)}`
    // 4. Instructions: "Respond to that specific offer — concede, hold, or counter — do not restate an opening position."
    
    // Mock dynamic concession logic to simulate the agent tracking state:
    // We step down our demands gradually across the rounds.
    const mockOffer: Offer = {
      price: Math.min(150000, 60000 + (state.currentRound * 5000)),
      contractLength: 12 + (state.currentRound >= 5 ? 12 : 0), // concede on length later
      sla: Math.min(48, 12 + (state.currentRound * 2)),
      paymentTerms: Math.max(15, 60 - (state.currentRound * 5))
    };

    // If we're close enough to the seller's offer, accept it (simulate reaching agreement)
    if (lastSellerOffer && state.currentRound > 3) {
      if (lastSellerOffer.price <= mockOffer.price + 5000) {
        return {
          role: "BUYER",
          content: "Those terms are acceptable. We have a deal.",
          action: "ACCEPT",
          offer: lastSellerOffer
        };
      }
    }

    return {
      role: "BUYER",
      content: `I have reviewed your offer. Since we have ${roundsRemaining} rounds left, I am willing to concede slightly. I propose these updated terms.`,
      offer: mockOffer,
      action: "PROPOSE"
    };
  }
}

export class NegotiationEngine {
  state: NegotiationState;
  buyer: LLMBuyerAgent;
  seller: RuleBasedCounterparty;
  playbook: string;

  constructor(
    playbook: string = "",
    buyerPrefs: AgentPreferences = defaultBuyerPreferences,
    sellerPrefs: AgentPreferences = defaultSellerPreferences,
    maxRounds: number = 10
  ) {
    this.playbook = playbook;
    this.state = {
      scenario: VendorContractScenario,
      maxRounds,
      currentRound: 0,
      transcript: [],
      status: "IN_PROGRESS",
    };
    this.buyer = new LLMBuyerAgent(this.state.scenario, buyerPrefs);
    this.seller = new RuleBasedCounterparty(this.state.scenario, sellerPrefs, buyerPrefs, maxRounds);
  }

  private generateSellerMessage(offer: Offer, isCounter: boolean = false): Message {
    const text = isCounter
      ? "I cannot accept that. What if we do: "
      : "Here is my initial proposal: ";
    
    const details = Object.entries(offer)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");

    return {
      role: "SELLER",
      content: text + details,
      offer,
      action: "PROPOSE"
    };
  }

  async runStep(): Promise<NegotiationState> {
    if (this.state.status !== "IN_PROGRESS") return this.state;

    // Seller goes first
    if (this.state.currentRound === 0 && this.state.transcript.length === 0) {
      const sellerOffer = this.seller.generateOffer(this.state.currentRound);
      this.state.transcript.push(this.generateSellerMessage(sellerOffer, false));
      return this.state;
    }

    const lastMessage = this.state.transcript[this.state.transcript.length - 1];

    if (lastMessage.role === "SELLER") {
      // Buyer's turn
      const buyerResponse = await this.buyer.generateResponse(this.state, this.playbook);
      this.state.transcript.push(buyerResponse);

      if (buyerResponse.action === "ACCEPT") {
        this.state.status = "AGREEMENT_REACHED";
        this.state.finalOffer = lastMessage.offer;
      } else if (buyerResponse.action === "WALK_AWAY") {
        this.state.status = "WALKED_AWAY";
      }

      // Check timeout
      if (this.state.status === "IN_PROGRESS" && this.state.currentRound >= this.state.maxRounds - 1) {
        this.state.status = "TIMEOUT";
      }
    } else {
      // Seller's turn
      if (lastMessage.offer) {
        const decision = this.seller.evaluateOffer(lastMessage.offer, this.state.currentRound);
        if (decision === "ACCEPT") {
          this.state.transcript.push({
            role: "SELLER",
            content: "I accept your proposal. We have a deal.",
            action: "ACCEPT",
            offer: lastMessage.offer
          });
          this.state.status = "AGREEMENT_REACHED";
          this.state.finalOffer = lastMessage.offer;
        } else {
          // Reject and counter
          this.state.currentRound++;
          if (this.state.currentRound >= this.state.maxRounds) {
             this.state.transcript.push({
               role: "SELLER",
               content: "We could not reach an agreement. I must walk away.",
               action: "WALK_AWAY"
             });
             this.state.status = "TIMEOUT";
          } else {
             const counterOffer = this.seller.generateOffer(this.state.currentRound);
             this.state.transcript.push(this.generateSellerMessage(counterOffer, true));
          }
        }
      } else {
        const counterOffer = this.seller.generateOffer(this.state.currentRound);
        this.state.transcript.push(this.generateSellerMessage(counterOffer, true));
      }
    }

    return this.state;
  }

  async runFullNegotiation(): Promise<NegotiationState> {
    while (this.state.status === "IN_PROGRESS") {
      await this.runStep();
    }
    return this.state;
  }
}
