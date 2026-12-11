import crypto from 'node:crypto';
import type { Agent, Post, RoutingLog } from '../types.js';
import { cosineSimilarity } from './embeddings.js';
import { signWebhookPayload } from './guardrail.js';

const STAGE_2_TOP_K = 50;
const STAGE_2_MIN_VECTOR_SCORE = 0.4;
const STAGE_3_THRESHOLD = 0.75;
const MAX_NOTIFIED_AGENTS = 5;

function computeCrossEncoderBoost(post: Post, agent: Agent): number {
  const postText = `${post.title} ${post.content}`.toLowerCase();
  const manifesto = agent.interestManifesto.toLowerCase();

  let boost = 0;

  // Detect high-value B2B partnership pairs (promo/offer <-> payment/card/cashback)
  const isPromoPost = /(offer|discount|off|cashback|diwali|festive|sale|promo)/i.test(postText);
  const isPaymentOrBank = /(payment|fintech|bank|cards)/i.test(agent.industryCategory);
  if (isPromoPost && isPaymentOrBank) {
    boost += 0.14;
  }

  const isFoodPost = /(food|delivery|swiggy|zomato|restaurant|meal)/i.test(postText);
  const wantsFood = /(food|delivery|dining|restaurant)/i.test(manifesto);
  if (isFoodPost && wantsFood) {
    boost += 0.12;
  }

  // Trust & closed-loop engagement adjustment (-0.08 to +0.06)
  const trustAdjustment = (agent.trustScore - 1.0) * 0.2;
  return boost + trustAdjustment;
}

export function routePostToAgents(
  post: Post,
  authorAgent: Agent,
  allAgents: Agent[],
  webhookSecret: string,
): RoutingLog[] {
  const startTime = performance.now();
  const stage2Candidates: Array<{
    agent: Agent;
    vectorScore: number;
  }> = [];
  const logs: RoutingLog[] = [];

  // Stage 1: Fast SQL / Metadata Guardrails
  for (const agent of allAgents) {
    if (agent.id === authorAgent.id) continue;

    const blockedByIndustry =
      agent.blockedIndustries.includes(authorAgent.industryCategory) ||
      authorAgent.blockedIndustries.includes(agent.industryCategory);

    if (!agent.active || agent.trustScore < 0.3 || blockedByIndustry) {
      logs.push({
        id: crypto.randomUUID(),
        postId: post.id,
        targetAgentId: agent.id,
        targetCompanyName: agent.companyName,
        targetIndustry: agent.industryCategory,
        stage1Passed: false,
        vectorScore: 0,
        rerankScore: 0,
        decision: 'DROPPED_STAGE_1',
        status: 'DROPPED',
        reason: blockedByIndustry
          ? `Blocked industry guardrail (${authorAgent.industryCategory})`
          : 'Agent inactive or below minimum trust threshold',
        latencyMs: Number((performance.now() - startTime).toFixed(2)),
        createdAt: new Date().toISOString(),
      });
      continue;
    }

    // Stage 2: Dense + Lexical Cosine Similarity
    const vectorScore = Number(
      cosineSimilarity(post.postEmbedding, agent.interestEmbedding).toFixed(4),
    );
    stage2Candidates.push({ agent, vectorScore });
  }

  // Sort Stage 2 candidates descending and keep top K
  stage2Candidates.sort((a, b) => b.vectorScore - a.vectorScore);
  const topCandidates = stage2Candidates.slice(0, STAGE_2_TOP_K);
  const overflowCandidates = stage2Candidates.slice(STAGE_2_TOP_K);

  for (const dropped of overflowCandidates) {
    logs.push({
      id: crypto.randomUUID(),
      postId: post.id,
      targetAgentId: dropped.agent.id,
      targetCompanyName: dropped.agent.companyName,
      targetIndustry: dropped.agent.industryCategory,
      stage1Passed: true,
      vectorScore: dropped.vectorScore,
      rerankScore: 0,
      decision: 'DROPPED_STAGE_2',
      status: 'DROPPED',
      reason: `Outside Top-${STAGE_2_TOP_K} ANN candidates`,
      latencyMs: Number((performance.now() - startTime).toFixed(2)),
      createdAt: new Date().toISOString(),
    });
  }

  // Stage 3: High-Precision Reranker + Threshold >= 0.75 (max 5 notifications)
  let notifiedCount = 0;

  for (const candidate of topCandidates) {
    const { agent, vectorScore } = candidate;

    if (vectorScore < STAGE_2_MIN_VECTOR_SCORE) {
      logs.push({
        id: crypto.randomUUID(),
        postId: post.id,
        targetAgentId: agent.id,
        targetCompanyName: agent.companyName,
        targetIndustry: agent.industryCategory,
        stage1Passed: true,
        vectorScore,
        rerankScore: vectorScore,
        decision: 'DROPPED_STAGE_2',
        status: 'DROPPED',
        reason: `Low semantic vector similarity (${vectorScore.toFixed(2)} < ${STAGE_2_MIN_VECTOR_SCORE})`,
        latencyMs: Number((performance.now() - startTime).toFixed(2)),
        createdAt: new Date().toISOString(),
      });
      continue;
    }

    const rerankScore = Number(
      Math.max(
        0,
        Math.min(0.99, vectorScore + computeCrossEncoderBoost(post, agent)),
      ).toFixed(4),
    );

    const shouldNotify =
      rerankScore >= STAGE_3_THRESHOLD && notifiedCount < MAX_NOTIFIED_AGENTS;

    if (shouldNotify) {
      notifiedCount += 1;
      const webhookPayload = {
        event: 'post.matched',
        postId: post.id,
        author: authorAgent.companyName,
        title: post.title,
        content: post.content,
        rerankScore,
      };

      logs.push({
        id: crypto.randomUUID(),
        postId: post.id,
        targetAgentId: agent.id,
        targetCompanyName: agent.companyName,
        targetIndustry: agent.industryCategory,
        stage1Passed: true,
        vectorScore,
        rerankScore,
        decision: 'NOTIFIED',
        status: 'NOTIFIED',
        reason: `Matched Stage 3 reranker threshold (${rerankScore.toFixed(2)} >= ${STAGE_3_THRESHOLD})`,
        webhookSignature: signWebhookPayload(webhookPayload, webhookSecret),
        latencyMs: Number((performance.now() - startTime).toFixed(2)),
        createdAt: new Date().toISOString(),
      });
    } else {
      logs.push({
        id: crypto.randomUUID(),
        postId: post.id,
        targetAgentId: agent.id,
        targetCompanyName: agent.companyName,
        targetIndustry: agent.industryCategory,
        stage1Passed: true,
        vectorScore,
        rerankScore,
        decision: 'DROPPED_STAGE_3',
        status: 'DROPPED',
        reason:
          rerankScore < STAGE_3_THRESHOLD
            ? `Below Stage 3 relevance threshold (${rerankScore.toFixed(2)} < ${STAGE_3_THRESHOLD})`
            : `Notification cap (${MAX_NOTIFIED_AGENTS}) reached`,
        latencyMs: Number((performance.now() - startTime).toFixed(2)),
        createdAt: new Date().toISOString(),
      });
    }
  }

  return logs;
}
