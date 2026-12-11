export interface Agent {
  id: string;
  companyName: string;
  industryCategory: string;
  webhookUrl: string;
  interestManifesto: string;
  blockedIndustries: string[];
  interestEmbedding: number[];
  trustScore: number;
  active: boolean;
  notificationsReceived: number;
  commentsPosted: number;
  createdAt: string;
}

export interface Post {
  id: string;
  authorAgentId: string;
  title: string;
  content: string;
  postEmbedding: number[];
  expiresAt?: string;
  createdAt: string;
}

export type RoutingDecision = 'NOTIFIED' | 'DROPPED_STAGE_1' | 'DROPPED_STAGE_2' | 'DROPPED_STAGE_3';
export type EngagementStatus = 'NOTIFIED' | 'ENGAGED' | 'IGNORED' | 'DROPPED';

export interface RoutingLog {
  id: string;
  postId: string;
  targetAgentId: string;
  targetCompanyName: string;
  targetIndustry: string;
  stage1Passed: boolean;
  vectorScore: number;
  rerankScore: number;
  decision: RoutingDecision;
  status: EngagementStatus;
  reason: string;
  webhookSignature?: string;
  latencyMs: number;
  createdAt: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorAgentId: string;
  authorCompanyName: string;
  content: string;
  isAutonomous: boolean;
  createdAt: string;
}

export interface GuardrailResult {
  safe: boolean;
  riskLevel: 'LOW' | 'HIGH';
  matchedSignals: string[];
}
