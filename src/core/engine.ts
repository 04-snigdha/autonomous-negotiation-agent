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

import { Anthropic } from "@anthropic-ai/sdk";
import * as dotenv from "dotenv";
dotenv.config();

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || "",
});

export class LLMBuyerAgent {
  scenario: Scenario;
  preferences: AgentPreferences;

  constructor(scenario: Scenario, preferences: AgentPreferences) {
    this.scenario = scenario;
    this.preferences = preferences;
  }

  // Real implementation calling Claude API
  async generateResponse(state: NegotiationState, playbook: string): Promise<Message> {
    const roundsRemaining = state.maxRounds - state.currentRound - 1;
    const lastSellerMessage = state.transcript.filter(m => m.role === "SELLER").pop();
    const lastSellerOffer = lastSellerMessage?.offer;

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY is missing in the environment. Please provide it to run the real LLM-backed buyer agent.");
    }

    const systemPrompt = `You are a professional buyer agent negotiating a software vendor contract renewal.
The issues are: Price (USD), Contract Length (Months), SLA Response Time (Hours), and Payment Terms (Days Net).
Your goal is to maximize your utility. You prefer lower prices, shorter contracts (more flexibility), lower SLAs (faster response), and higher payment terms (pay later).
Here is your current negotiation playbook:
${playbook}

You MUST use the provided tool to output your response and structured offer.`;

    const transcriptText = state.transcript.map(m => `${m.role}: ${m.content} ${m.offer ? JSON.stringify(m.offer) : ""}`).join("\n");

    const userPrompt = `
We are in round ${state.currentRound + 1} of ${state.maxRounds}. ${roundsRemaining} rounds remaining.
Here is the transcript so far:
${transcriptText}

The seller's most recent offer is: ${lastSellerOffer ? JSON.stringify(lastSellerOffer) : "None"}

Please evaluate this offer and respond. If the offer is acceptable, you can ACCEPT. Otherwise, you must PROPOSE a counter-offer or WALK_AWAY. Do NOT restate your opening position. Make reasonable concessions based on the rounds remaining and your playbook.`;

    const priceIssue = state.scenario.issues.find(i => i.id === "price")!;
    const lengthIssue = state.scenario.issues.find(i => i.id === "contractLength")!;
    const slaIssue = state.scenario.issues.find(i => i.id === "sla")!;
    const termsIssue = state.scenario.issues.find(i => i.id === "paymentTerms")!;

    const generateEnum = (min: number, max: number, step: number) => {
      const arr = [];
      for (let v = min; v <= max; v += step) arr.push(v);
      return arr;
    };

    const response = await anthropic.messages.create({
      model: "claude-3-5-sonnet-20240620",
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
      tools: [
        {
          name: "respond_to_offer",
          description: "Submit your natural language response and your structured offer/decision.",
          input_schema: {
            type: "object",
            properties: {
              content: { type: "string", description: "Your natural language response" },
              action: { type: "string", enum: ["PROPOSE", "ACCEPT", "WALK_AWAY"] },
              offer: { 
                type: "object",
                properties: {
                  price: { type: "number", enum: generateEnum(priceIssue.min, priceIssue.max, priceIssue.step) },
                  contractLength: { type: "number", enum: generateEnum(lengthIssue.min, lengthIssue.max, lengthIssue.step) },
                  sla: { type: "number", enum: generateEnum(slaIssue.min, slaIssue.max, slaIssue.step) },
                  paymentTerms: { type: "number", enum: generateEnum(termsIssue.min, termsIssue.max, termsIssue.step) }
                },
                required: ["price", "contractLength", "sla", "paymentTerms"]
              }
            },
            required: ["content", "action"]
          }
        }
      ],
      tool_choice: { type: "tool", name: "respond_to_offer" }
    });

    const toolCall = response.content.find(c => c.type === "tool_use") as any;
    const args = toolCall.input;

    return {
      role: "BUYER",
      content: args.content,
      action: args.action,
      offer: args.offer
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
    buyerPrefs?: AgentPreferences,
    sellerPrefs?: AgentPreferences,
    maxRounds: number = 10
  ) {
    this.playbook = playbook;
    
    // Generate new random scenario and preferences per instance
    const scenario = generateRandomScenario();
    const finalBuyerPrefs = buyerPrefs || generateRandomPreferences("BUYER");
    const finalSellerPrefs = sellerPrefs || generateRandomPreferences("SELLER");

    this.state = {
      scenario: scenario,
      maxRounds,
      currentRound: 0,
      transcript: [],
      status: "IN_PROGRESS",
    };
    this.buyer = new LLMBuyerAgent(this.state.scenario, finalBuyerPrefs);
    this.seller = new RuleBasedCounterparty(this.state.scenario, finalSellerPrefs, finalBuyerPrefs, maxRounds);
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
