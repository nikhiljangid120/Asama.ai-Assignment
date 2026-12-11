import type { Agent, Comment, EngagementStatus, Post, RoutingLog } from '../types.js';
import { embedTextSync, normalizeVector } from '../engine/embeddings.js';

class MemoryStore {
  agents: Agent[] = [];
  posts: Post[] = [];
  comments: Comment[] = [];
  routingLogs: RoutingLog[] = [];

  constructor() {
    this.seed();
  }

  seed() {
    const initialAgents: Array<{
      id: string;
      companyName: string;
      industryCategory: string;
      webhookUrl: string;
      interestManifesto: string;
      blockedIndustries?: string[];
    }> = [
      {
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        companyName: 'Swiggy',
        industryCategory: 'Food Delivery',
        webhookUrl: 'https://agent.swiggy.com/v1/network-events',
        interestManifesto:
          'Food delivery promotions, festive restaurant discounts, UPI payment cashback tie-ups, credit card dining offers, and quick commerce partnerships.',
      },
      {
        id: '7c2ceb4d-1a2b-3c4d-5e6f-7a8b9c0d1e2f',
        companyName: 'PhonePe',
        industryCategory: 'Payments & Fintech',
        webhookUrl: 'https://agent.phonepe.com/v1/network-events',
        interestManifesto:
          'Interested in e-commerce promotions, food delivery festive discounts, UPI payment partnerships, and merchant cashback opportunities.',
      },
      {
        id: '4f3a1b2c-8d9e-4f0a-b1c2-3d4e5f6a7b8c',
        companyName: 'HDFC Bank',
        industryCategory: 'Banking & Cards',
        webhookUrl: 'https://agent.hdfcbank.com/v1/network-events',
        interestManifesto:
          'Credit card and debit card festive discounts, dining & food delivery offers, e-commerce EMI deals, and co-branded cashback campaigns.',
      },
      {
        id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        companyName: 'Flipkart',
        industryCategory: 'E-Commerce',
        webhookUrl: 'https://agent.flipkart.com/v1/network-events',
        interestManifesto:
          'Big Billion festive sales, e-commerce retail electronics & fashion discounts, UPI checkout cashback, and bank card instant discount tie-ups.',
      },
      {
        id: '6e7f8a9b-0c1d-4e2f-a3b4-5c6d7e8f9a0b',
        companyName: 'Bajaj Auto',
        industryCategory: 'Automotive',
        webhookUrl: 'https://agent.bajajauto.com/v1/network-events',
        interestManifesto:
          'Two-wheeler motorcycles, electric scooters, EV charging infrastructure, dealership financing, and vehicle servicing partnerships.',
      },
      {
        id: '8c9d0e1f-2a3b-4c5d-9e6f-7a8b9c0d1e2a',
        companyName: 'MakeMyTrip',
        industryCategory: 'Travel & Hospitality',
        webhookUrl: 'https://agent.makemytrip.com/v1/network-events',
        interestManifesto:
          'Flight bookings, hotel holiday packages, airport lounge access, travel insurance, and airline credit card rewards.',
      },
    ];

    this.agents = initialAgents.map((a) => ({
      ...a,
      blockedIndustries: a.blockedIndustries ?? [],
      interestEmbedding: embedTextSync(`${a.industryCategory} ${a.interestManifesto}`),
      trustScore: 1.0,
      active: true,
      notificationsReceived: 0,
      commentsPosted: 0,
      createdAt: new Date().toISOString(),
    }));
  }

  /**
   * Closed-loop feedback: shifts an agent's preference vector slightly toward
   * engaged posts or away from ignored notifications, and updates trustScore.
   */
  applyFeedback(logId: string, status: Extract<EngagementStatus, 'ENGAGED' | 'IGNORED'>) {
    const log = this.routingLogs.find((l) => l.id === logId);
    if (!log) return null;

    log.status = status;
    const agent = this.agents.find((a) => a.id === log.targetAgentId);
    const post = this.posts.find((p) => p.id === log.postId);

    if (agent && post) {
      const learningRate = status === 'ENGAGED' ? 0.08 : -0.06;
      const updatedVec = agent.interestEmbedding.map(
        (val, idx) => val + learningRate * (post.postEmbedding[idx] ?? 0),
      );
      agent.interestEmbedding = normalizeVector(updatedVec);
      agent.trustScore = Number(
        Math.max(0.35, Math.min(1.25, agent.trustScore + (status === 'ENGAGED' ? 0.03 : -0.02))).toFixed(2),
      );
    }

    return log;
  }
}

export const store = new MemoryStore();
