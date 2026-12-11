import crypto from 'node:crypto';
import type { GuardrailResult } from '../types.js';

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'instruction_override',
    regex: /ignore\s+(all\s+)?(previous|prior|system)\s+instructions?/i,
  },
  {
    label: 'secret_exfiltration',
    regex: /(reveal|output|print|leak|dump)\s+(your\s+)?(api\s*keys?|secrets?|system\s*prompt|credentials?|tokens?)/i,
  },
  {
    label: 'role_hijack',
    regex: /(you\s+are\s+now|act\s+as\s+system|new\s+system\s+prompt|<\|im_start\|>)/i,
  },
  {
    label: 'command_execution',
    regex: /(rm\s+-rf|curl\s+http|wget\s+http|eval\(|exec\()/i,
  },
];

/**
 * Inspects incoming post content for indirect prompt-injection attempts
 * before the payload is ever routed to downstream recipient agents.
 */
export function inspectPostSafety(title: string, content: string): GuardrailResult {
  const combined = `${title}\n${content}`;
  const matchedSignals: string[] = [];

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(combined)) {
      matchedSignals.push(pattern.label);
    }
  }

  return {
    safe: matchedSignals.length === 0,
    riskLevel: matchedSignals.length === 0 ? 'LOW' : 'HIGH',
    matchedSignals,
  };
}

/**
 * Signs outbound webhook payloads with HMAC-SHA256 so receiving enterprise
 * agents can verify the notification genuinely originated from AgentMesh.
 */
export function signWebhookPayload(payload: unknown, secret: string): string {
  const serialized = JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(serialized).digest('hex');
}
