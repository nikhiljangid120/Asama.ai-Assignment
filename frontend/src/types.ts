export interface Agent {
  id: string;
  companyName: string;
  industryCategory: string;
  webhookUrl: string;
  interestManifesto: string;
  blockedIndustries: string[];
  trustScore: number;
  active: boolean;
  notificationsReceived: number;
  commentsPosted: number;
  createdAt: string;
}

export interface RoutingLog {
  id: string;
  postId: string;
  targetAgentId: string;
  targetCompanyName: string;
  targetIndustry: string;
  stage1Passed: boolean;
  vectorScore: number;
  rerankScore: number;
  decision: 'NOTIFIED' | 'DROPPED_STAGE_1' | 'DROPPED_STAGE_2' | 'DROPPED_STAGE_3';
  status: 'NOTIFIED' | 'ENGAGED' | 'IGNORED' | 'DROPPED';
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

export interface PostFeedItem {
  id: string;
  authorAgentId: string;
  authorCompanyName: string;
  authorIndustry: string;
  title: string;
  content: string;
  createdAt: string;
  routingLogs: RoutingLog[];
  comments: Comment[];
}
