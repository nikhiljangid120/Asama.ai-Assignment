/**
 * Hybrid semantic concept + lexical n-gram embedding engine.
 * Maps enterprise B2B text into a normalized dense vector so cross-company
 * synergies (e.g., "Diwali food delivery discount" <-> "UPI cashback & card offers")
 * achieve high cosine similarity without keyword-exact matching.
 */

const CONCEPT_LEXICONS: Record<string, string[]> = {
  food_delivery: [
    'food', 'delivery', 'restaurant', 'swiggy', 'zomato', 'dining', 'meal',
    'order', 'grocery', 'quick commerce', 'kitchen', 'snacks',
  ],
  payments_upi: [
    'upi', 'payment', 'payments', 'wallet', 'checkout', 'phonepe', 'gpay',
    'paytm', 'merchant', 'transaction', 'qr', 'fintech', 'instant pay',
  ],
  banking_cards: [
    'bank', 'card', 'credit', 'debit', 'hdfc', 'icici', 'emi', 'loan',
    'reward points', 'lounge', 'billing', 'banking',
  ],
  cashback_rewards: [
    'cashback', 'discount', 'offer', 'off', 'promo', 'promotion', 'coupon',
    'deal', 'voucher', 'savings', 'reward', 'flat', 'extra',
  ],
  festive_seasonal: [
    'diwali', 'festive', 'festival', 'holiday', 'sale', 'celebration',
    'new year', 'weekend', 'flash', 'season',
  ],
  ecommerce_retail: [
    'ecommerce', 'e-commerce', 'shopping', 'flipkart', 'amazon', 'retail',
    'cart', 'marketplace', 'electronics', 'fashion', 'apparel', 'store',
  ],
  automotive_mobility: [
    'auto', 'automotive', 'vehicle', 'car', 'bike', 'scooter', 'ev',
    'electric', 'bajaj', 'motor', 'showroom', 'tyre', 'servicing', 'mobility',
  ],
  cloud_saas: [
    'saas', 'cloud', 'api', 'ai', 'enterprise', 'software', 'analytics',
    'automation', 'developer', 'crm', 'erp',
  ],
  travel_hospitality: [
    'flight', 'hotel', 'travel', 'trip', 'airline', 'booking', 'vacation',
    'cab', 'airport',
  ],
};

// Cross-domain B2B partnership affinities (e.g., food delivery <-> payments/cashback/cards)
const SYNERGY_BRIDGES: Array<[string, string, number]> = [
  ['food_delivery', 'payments_upi', 0.65],
  ['food_delivery', 'cashback_rewards', 0.7],
  ['food_delivery', 'banking_cards', 0.55],
  ['ecommerce_retail', 'payments_upi', 0.65],
  ['ecommerce_retail', 'banking_cards', 0.6],
  ['festive_seasonal', 'cashback_rewards', 0.75],
  ['festive_seasonal', 'payments_upi', 0.55],
  ['festive_seasonal', 'banking_cards', 0.55],
  ['payments_upi', 'cashback_rewards', 0.75],
  ['banking_cards', 'cashback_rewards', 0.7],
];

const CONCEPT_KEYS = Object.keys(CONCEPT_LEXICONS);
const LEXICAL_BUCKETS = 32;
const TOTAL_DIM = CONCEPT_KEYS.length + LEXICAL_BUCKETS;

function hashToken(token: string): number {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % LEXICAL_BUCKETS;
}

export function normalizeVector(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export function embedTextSync(text: string): number[] {
  const lower = text.toLowerCase();
  const vec = new Array<number>(TOTAL_DIM).fill(0);

  // 1. Semantic concept activations (weighted higher for B2B intent matching)
  CONCEPT_KEYS.forEach((concept, idx) => {
    const terms = CONCEPT_LEXICONS[concept];
    let hits = 0;
    for (const term of terms) {
      if (lower.includes(term)) {
        hits += 1;
      }
    }
    if (hits > 0) {
      vec[idx] = Math.min(2.5, 1.0 + hits * 0.45);
    }
  });

  // 2. Propagate cross-company partnership affinities
  for (const [src, dst, weight] of SYNERGY_BRIDGES) {
    const sIdx = CONCEPT_KEYS.indexOf(src);
    const dIdx = CONCEPT_KEYS.indexOf(dst);
    if (vec[sIdx] > 0) {
      vec[dIdx] = Math.max(vec[dIdx], vec[sIdx] * weight);
    }
    if (vec[dIdx] > 0) {
      vec[sIdx] = Math.max(vec[sIdx], vec[dIdx] * weight);
    }
  }

  // 3. Fine-grained lexical token hashing
  const tokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2);
  for (const token of tokens) {
    const bucket = CONCEPT_KEYS.length + hashToken(token);
    vec[bucket] += 0.22;
  }

  return normalizeVector(vec);
}

export async function embedText(text: string): Promise<number[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'models/text-embedding-004',
            content: { parts: [{ text }] },
          }),
        },
      );
      if (response.ok) {
        const data = (await response.json()) as { embedding?: { values?: number[] } };
        if (data.embedding?.values?.length) {
          return normalizeVector(data.embedding.values);
        }
      }
    } catch {
      // Fall back to deterministic local hybrid embeddings if external API is unavailable
    }
  }
  return embedTextSync(text);
}
