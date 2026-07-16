export interface Issue {
  id: string;
  name: string;
  description: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface Scenario {
  issues: Issue[];
}

export function generateRandomScenario(): Scenario {
  return {
    issues: [
      {
        id: "price",
        name: "Annual Price",
        description: "The annual cost of the software license",
        min: 50000 + Math.floor(Math.random() * 3) * 10000, // 50k to 70k
        max: 150000 + Math.floor(Math.random() * 4) * 10000, // 150k to 180k
        step: 5000,
        unit: "USD",
      },
      {
        id: "contractLength",
        name: "Contract Length",
        description: "Duration of the commitment",
        min: 12,
        max: 36,
        step: 12,
        unit: "Months",
      },
      {
        id: "sla",
        name: "SLA Response Time",
        description: "Guaranteed support response time",
        min: 1 + Math.floor(Math.random() * 4), // 1 to 4
        max: 48 + Math.floor(Math.random() * 24), // 48 to 71
        step: 1,
        unit: "Hours",
      },
      {
        id: "paymentTerms",
        name: "Payment Terms",
        description: "Number of days to pay an invoice",
        min: 15,
        max: 90,
        step: 15,
        unit: "Days",
      },
    ],
  };
}

export const VendorContractScenario: Scenario = generateRandomScenario();
