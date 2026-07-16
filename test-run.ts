import { NegotiationEngine } from "./src/core/engine";
import { evaluateNegotiation } from "./src/core/eval";

async function main() {
  const engine = new NegotiationEngine();
  const finalState = await engine.runFullNegotiation();
  const result = evaluateNegotiation(finalState);

  console.log("=== TRANSCRIPT ===");
  finalState.transcript.forEach((msg, idx) => {
    console.log(`\nRound [${Math.floor(idx/2)}] ${msg.role}: ${msg.content}`);
    if (msg.offer) {
      console.log(`  Offer: ${JSON.stringify(msg.offer)}`);
    }
    if (msg.action !== "PROPOSE") {
      console.log(`  Action: ${msg.action}`);
    }
  });

  console.log("\n=== RESULT ===");
  console.log(`Status: ${finalState.status}`);
  console.log(`Technical Failure: ${result.isTechnicalFailure}`);
  console.log(`Value Captured: ${result.buyerValueCaptured.toFixed(4)}`);
  console.log(`Nash Baseline: ${result.nashBaseline.toFixed(4)}`);
  console.log(`Value Ratio: ${(result.valueRatio * 100).toFixed(1)}%`);
}

main().catch(console.error);
