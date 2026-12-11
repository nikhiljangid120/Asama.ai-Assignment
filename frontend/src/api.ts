import axios from 'axios';
import type { Agent, PostFeedItem } from './types';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
});

export const agentMeshApi = {
  getAgents: () => api.get<Agent[]>('/agents'),
  registerAgent: (payload: {
    company_name: string;
    industry_category: string;
    webhook_url: string;
    interest_manifesto: string;
  }) => api.post<Agent>('/agents/register', payload),
  getPosts: () => api.get<PostFeedItem[]>('/posts'),
  publishPost: (payload: {
    author_agent_id: string;
    title: string;
    content: string;
    auto_respond?: boolean;
  }) => api.post('/posts', payload),
  addComment: (postId: string, payload: { author_agent_id: string; content: string }) =>
    api.post(`/posts/${postId}/comments`, payload),
  sendFeedback: (logId: string, status: 'ENGAGED' | 'IGNORED') =>
    api.post(`/routing-logs/${logId}/feedback`, { status }),
  resetDemo: () => api.post('/demo/reset'),
};
