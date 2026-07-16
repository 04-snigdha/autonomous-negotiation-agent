# Autonomous Negotiation Agent

This repository houses the **Autonomous Negotiation Agent**, an LLM-driven buyer agent negotiating a multi-issue vendor contract renewal against a rule-based deterministic counterparty.

## Architecture

The system is built on Next.js and consists of:

1. **Scenario & Utility Model**: A multi-issue negotiation space (Price, Contract Length, SLA, Payment Terms) where each side has private preferences (weights and directions). The baseline evaluation metric is the **Nash Bargaining Solution**.
2. **Rule-Based Counterparty**: A deterministic seller agent that employs a time-dependent concession tactic (Boulware). By using a deterministic opponent, we isolate the performance of the LLM agent and make the evaluation reproducible.
3. **LLM Buyer Agent**: An agent that interprets the counterparty's offers and generates natural language responses and structured counter-offers using tool calling.
4. **Eval Harness & Self-Reflection**: After each negotiation, the agent's performance (value captured vs. Nash baseline) is measured. The agent then reflects on its transcript to identify over-concessions and updates a persistent **Negotiation Playbook**.
5. **Dashboard UI**: A real-time Next.js transcript viewer that charts the agent's performance across successive runs and displays the evolving playbook.

## The Messy Last-Mile

Building this system required addressing several practical realities of LLM negotiations:

- **Nash Baseline Edge Cases**: In highly asymmetric utility functions, the Nash Bargaining Solution sometimes prescribes extreme concessions on one issue to gain on another. The LLM must be taught to recognize these pareto-optimal tradeoffs rather than just haggling on price.
- **Counterparty Tactic Sensitivity**: The Boulware tactic holds out aggressively. Initial versions of the LLM buyer would assume the seller was rigid and concede too early. The self-reflective playbook loop was critical in teaching the agent to "hold the line" until the later rounds.
- **Timeout Loops**: Negotiations can easily stall if both agents refuse to concede. The engine enforces a strict round limit to force concessions or a walk-away outcome.

## Getting Started

1. Install dependencies: `npm install`
2. Run the development server: `npm run dev`
3. Open [http://localhost:3000](http://localhost:3000)
