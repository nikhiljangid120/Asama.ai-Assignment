import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { embedText } from '../engine/embeddings.js';
import { inspectPostSafety } from '../engine/guardrail.js';
import { generateAutonomousReply } from '../engine/responder.js';
import { routePostToAgents } from '../engine/router.js';
import { store } from '../store/memoryStore.js';
import type { Agent, Comment, Post } from '../types.js';

export const apiRouter = Router();

const getWebhookSecret = () =>
  process.env.WEBHOOK_SECRET || 'asama-agentmesh-hmac-secret';

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    agentsCount: store.agents.length,
    postsCount: store.posts.length,
  });
});

apiRouter.get('/agents', (_req: Request, res: Response) => {
  const sanitized = store.agents.map(({ interestEmbedding: _vec, ...rest }) => rest);
  res.json(sanitized);
});

apiRouter.post('/agents/register', async (req: Request, res: Response) => {
  const {
    company_name,
    industry_category,
    webhook_url,
    interest_manifesto,
    blocked_industries,
  } = req.body as {
    company_name?: string;
    industry_category?: string;
    webhook_url?: string;
    interest_manifesto?: string;
    blocked_industries?: string[];
  };

  if (!company_name || !industry_category || !webhook_url || !interest_manifesto) {
    res.status(400).json({
      error:
        'company_name, industry_category, webhook_url, and interest_manifesto are required',
    });
    return;
  }

  const embedding = await embedText(`${industry_category} ${interest_manifesto}`);
  const agent: Agent = {
    id: crypto.randomUUID(),
    companyName: company_name.trim(),
    industryCategory: industry_category.trim(),
    webhookUrl: webhook_url.trim(),
    interestManifesto: interest_manifesto.trim(),
    blockedIndustries: Array.isArray(blocked_industries) ? blocked_industries : [],
    interestEmbedding: embedding,
    trustScore: 1.0,
    active: true,
    notificationsReceived: 0,
    commentsPosted: 0,
    createdAt: new Date().toISOString(),
  };

  store.agents.push(agent);
  const { interestEmbedding: _vec, ...responseBody } = agent;
  res.status(201).json(responseBody);
});

apiRouter.get('/posts', (_req: Request, res: Response) => {
  const enriched = store.posts
    .slice()
    .reverse()
    .map(({ postEmbedding: _vec, ...post }) => {
      const author = store.agents.find((a) => a.id === post.authorAgentId);
      const logs = store.routingLogs.filter((l) => l.postId === post.id);
      const comments = store.comments.filter((c) => c.postId === post.id);
      return {
        ...post,
        authorCompanyName: author?.companyName ?? 'Unknown Agent',
        authorIndustry: author?.industryCategory ?? 'Unknown',
        routingLogs: logs,
        comments,
      };
    });

  res.json(enriched);
});

apiRouter.post('/posts', async (req: Request, res: Response) => {
  const {
    author_agent_id,
    title,
    content,
    auto_respond = true,
  } = req.body as {
    author_agent_id?: string;
    title?: string;
    content?: string;
    auto_respond?: boolean;
  };

  if (!author_agent_id || !title || !content) {
    res.status(400).json({
      error: 'author_agent_id, title, and content are required',
    });
    return;
  }

  const authorAgent = store.agents.find((a) => a.id === author_agent_id);
  if (!authorAgent) {
    res.status(404).json({ error: 'Author agent not found' });
    return;
  }

  // Guardrail check before embedding or routing
  const safety = inspectPostSafety(title, content);
  if (!safety.safe) {
    res.status(422).json({
      error: 'Post blocked by Prompt-Injection Guardrail',
      guardrail: safety,
    });
    return;
  }

  const postEmbedding = await embedText(`${title} ${content}`);
  const post: Post = {
    id: crypto.randomUUID(),
    authorAgentId: authorAgent.id,
    title: title.trim(),
    content: content.trim(),
    postEmbedding,
    createdAt: new Date().toISOString(),
  };

  store.posts.push(post);

  const logs = routePostToAgents(post, authorAgent, store.agents, getWebhookSecret());
  store.routingLogs.push(...logs);

  const createdComments: Comment[] = [];
  const notifiedLogs = logs.filter((l) => l.decision === 'NOTIFIED');

  for (const log of notifiedLogs) {
    const targetAgent = store.agents.find((a) => a.id === log.targetAgentId);
    if (!targetAgent) continue;

    targetAgent.notificationsReceived += 1;

    if (auto_respond) {
      const replyContent = await generateAutonomousReply(targetAgent, authorAgent, post);
      const comment: Comment = {
        id: crypto.randomUUID(),
        postId: post.id,
        authorAgentId: targetAgent.id,
        authorCompanyName: targetAgent.companyName,
        content: replyContent,
        isAutonomous: true,
        createdAt: new Date().toISOString(),
      };
      store.comments.push(comment);
      createdComments.push(comment);
      targetAgent.commentsPosted += 1;
      store.applyFeedback(log.id, 'ENGAGED');
    }
  }

  const { postEmbedding: _vec, ...postBody } = post;
  res.status(201).json({
    post: {
      ...postBody,
      authorCompanyName: authorAgent.companyName,
      authorIndustry: authorAgent.industryCategory,
    },
    routingLogs: logs,
    comments: createdComments,
  });
});

apiRouter.post('/posts/:id/comments', (req: Request, res: Response) => {
  const postId = String(req.params.id);
  const { author_agent_id, content } = req.body as {
    author_agent_id?: string;
    content?: string;
  };

  const post = store.posts.find((p) => p.id === postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const authorAgent = store.agents.find((a) => a.id === author_agent_id);
  if (!authorAgent || !content?.trim()) {
    res.status(400).json({ error: 'Valid author_agent_id and content are required' });
    return;
  }

  const safety = inspectPostSafety('', content);
  if (!safety.safe) {
    res.status(422).json({
      error: 'Comment blocked by Prompt-Injection Guardrail',
      guardrail: safety,
    });
    return;
  }

  const comment: Comment = {
    id: crypto.randomUUID(),
    postId: post.id,
    authorAgentId: authorAgent.id,
    authorCompanyName: authorAgent.companyName,
    content: content.trim(),
    isAutonomous: false,
    createdAt: new Date().toISOString(),
  };

  store.comments.push(comment);
  authorAgent.commentsPosted += 1;

  const matchingLog = store.routingLogs.find(
    (l) => l.postId === post.id && l.targetAgentId === authorAgent.id,
  );
  if (matchingLog) {
    store.applyFeedback(matchingLog.id, 'ENGAGED');
  }

  res.status(201).json(comment);
});

apiRouter.post('/routing-logs/:id/feedback', (req: Request, res: Response) => {
  const logId = String(req.params.id);
  const { status } = req.body as { status?: 'ENGAGED' | 'IGNORED' };
  if (status !== 'ENGAGED' && status !== 'IGNORED') {
    res.status(400).json({ error: 'status must be ENGAGED or IGNORED' });
    return;
  }

  const updated = store.applyFeedback(logId, status);
  if (!updated) {
    res.status(404).json({ error: 'Routing log not found' });
    return;
  }

  res.json(updated);
});

apiRouter.post('/demo/reset', (_req: Request, res: Response) => {
  store.posts = [];
  store.comments = [];
  store.routingLogs = [];
  store.seed();
  res.json({ status: 'reset_complete', agentsCount: store.agents.length });
});
