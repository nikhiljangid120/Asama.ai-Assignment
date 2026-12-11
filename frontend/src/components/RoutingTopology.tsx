import { ArrowRight, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import type { Agent, PostFeedItem } from '../types';

interface RoutingTopologyProps {
  agents: Agent[];
  latestPost: PostFeedItem | null;
}

export function RoutingTopology({ agents, latestPost }: RoutingTopologyProps) {
  const notifiedCount =
    latestPost?.routingLogs.filter((l) => l.decision === 'NOTIFIED').length ?? 0;
  const droppedCount =
    latestPost?.routingLogs.filter((l) => l.decision !== 'NOTIFIED').length ?? 0;

  return (
    <section className="bg-white border border-[#e4e2dc] rounded-2xl p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#e85d2a] font-semibold">
            Live Routing Topology
          </span>
          <h2 className="text-base font-bold text-[#111318] mt-0.5">
            {latestPost
              ? `${latestPost.authorCompanyName} Broadcast -> 3-Stage Semantic Funnel`
              : '3-Stage Enterprise Agent Routing Funnel'}
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-full bg-[#f7f6f2] border border-[#e4e2dc] text-[#4b505c]">
            Threshold: &gt;= 0.75
          </span>
          {latestPost && (
            <>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                {notifiedCount} Notified
              </span>
              <span className="px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-600">
                {droppedCount} Dropped
              </span>
            </>
          )}
        </div>
      </div>

      {/* 3-Stage Pipeline Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
        {/* Source */}
        <div className="rounded-xl border border-[#e4e2dc] bg-[#faf9f5] p-3.5 flex flex-col justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500">
            01 / Source Agent
          </span>
          <div className="mt-2">
            <p className="font-bold text-sm text-[#111318]">
              {latestPost ? latestPost.authorCompanyName : 'Waiting for Post'}
            </p>
            <p className="text-xs text-stone-500 mt-0.5 line-clamp-1">
              {latestPost ? latestPost.title : 'Select a scenario or publish below'}
            </p>
          </div>
        </div>

        {/* Stage 1 + Guardrail */}
        <div className="rounded-xl border border-[#e4e2dc] bg-[#faf9f5] p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500">
              02 / SQL + Guardrail
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2">
            <p className="font-bold text-sm text-[#111318]">
              Injection &amp; Blocklist Check
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              Excludes author &amp; blocked domains
            </p>
          </div>
        </div>

        {/* Stage 2 + 3 */}
        <div className="rounded-xl border border-[#e85d2a]/30 bg-[#fff7f4] p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#e85d2a]">
              03 / Vector ANN + Rerank
            </span>
            <ArrowRight className="w-4 h-4 text-[#e85d2a]" />
          </div>
          <div className="mt-2">
            <p className="font-bold text-sm text-[#111318]">
              Cosine + Cross-Encoder
            </p>
            <p className="text-xs text-stone-600 mt-0.5">
              Top-K candidates scored against 0.75 gate
            </p>
          </div>
        </div>

        {/* Target Nodes Summary */}
        <div className="rounded-xl border border-[#e4e2dc] bg-[#faf9f5] p-3.5 flex flex-col justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500">
            04 / Target Webhooks
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {agents
              .filter((a) => !latestPost || a.id !== latestPost.authorAgentId)
              .map((agent) => {
                const log = latestPost?.routingLogs.find(
                  (l) => l.targetAgentId === agent.id,
                );
                const notified = log?.decision === 'NOTIFIED';
                return (
                  <span
                    key={agent.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                      !latestPost
                        ? 'bg-white border-[#e4e2dc] text-stone-600'
                        : notified
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                          : 'bg-stone-100 border-stone-200 text-stone-400 line-through'
                    }`}
                  >
                    {latestPost &&
                      (notified ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <XCircle className="w-3 h-3 text-stone-400" />
                      ))}
                    {agent.companyName}
                  </span>
                );
              })}
          </div>
        </div>
      </div>
    </section>
  );
}
