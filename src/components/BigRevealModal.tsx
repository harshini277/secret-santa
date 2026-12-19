import { useState } from 'react';
import { motion } from 'framer-motion';
import { Award, CheckCircle2, Sparkles, X } from 'lucide-react';
import type { BigRevealResponse } from '../types';
import { formatDate, getInitials } from '../utils/format';

interface BigRevealModalProps {
  open: boolean;
  onClose: () => void;
  data: BigRevealResponse | null;
  eventName: string;
}

export function BigRevealModal({ open, onClose, data, eventName }: BigRevealModalProps) {
  const [hoveredGiverId, setHoveredGiverId] = useState<string | null>(null);

  if (!open || !data) return null;

  // Order nodes cleanly along the cycle(s) so the circular SVG chain looks gorgeous!
  const orderedNodes: Array<{ userId: string; name: string }> = [];
  const nextByGiver = new Map(data.chain.map((e) => [e.giverId, e]));
  const visited = new Set<string>();
  for (const edge of data.chain) {
    if (visited.has(edge.giverId)) continue;
    let cur: string | undefined = edge.giverId;
    while (cur && !visited.has(cur)) {
      visited.add(cur);
      const curEdge = nextByGiver.get(cur);
      if (curEdge) {
        orderedNodes.push({ userId: curEdge.giverId, name: curEdge.giverName });
        cur = curEdge.recipientId;
      } else {
        break;
      }
    }
  }

  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = Math.min(126, 95 + orderedNodes.length * 4);
  const posById = new Map<string, { x: number; y: number }>();

  orderedNodes.forEach((node, idx) => {
    const angle = (idx / Math.max(orderedNodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
    posById.set(node.userId, {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    });
  });

  const activeEdge = hoveredGiverId ? nextByGiver.get(hoveredGiverId) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091D19]/75 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="paper-card relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl p-6 sm:p-8"
      >
        <div className="airmail-trim absolute inset-x-0 top-0 h-2" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Big Reveal"
          className="absolute right-5 top-5 rounded-full border border-[#0F2E28]/20 bg-white p-2 text-[#0F2E28] hover:border-[#B1202F] hover:text-[#B1202F]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2BE63]/40 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5A420D]">
            <Sparkles className="h-3.5 w-3.5 text-[#B1202F]" />
            Post-Exchange Ceremony · {formatDate(data.bigRevealAt)}
          </span>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
            The Big Reveal:{' '}
            <span className="font-editorial text-4xl font-normal italic text-[#B1202F]">
              {eventName}
            </span>
          </h2>
          <p className="mt-1 text-sm text-[#50605B]">
            Hover any badge on the winter wreath graph to trace who gifted whom!
          </p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Interactive Circular SVG Chain Graph */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#0F2E28]/15 bg-[#0F2E28] p-4 text-[#FAF6EC] lg:col-span-6">
            <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[340px]">
              <defs>
                <marker
                  id="arrow-gold"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#E2BE63" />
                </marker>
                <marker
                  id="arrow-dim"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(230,240,244,0.45)" />
                </marker>
              </defs>

              <circle
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke="rgba(226,190,99,0.18)"
                strokeDasharray="4 6"
              />

              {/* Edges */}
              {data.chain.map((edge) => {
                const from = posById.get(edge.giverId);
                const to = posById.get(edge.recipientId);
                if (!from || !to) return null;
                const isActive = hoveredGiverId === edge.giverId;
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                const len = Math.hypot(dx, dy) || 1;
                const pad = 22;
                const x1 = from.x + (dx / len) * pad;
                const y1 = from.y + (dy / len) * pad;
                const x2 = to.x - (dx / len) * (pad + 3);
                const y2 = to.y - (dy / len) * (pad + 3);

                return (
                  <line
                    key={`${edge.giverId}-${edge.recipientId}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isActive ? '#E2BE63' : hoveredGiverId ? 'rgba(230,240,244,0.18)' : 'rgba(230,240,244,0.48)'}
                    strokeWidth={isActive ? 3.2 : 1.7}
                    markerEnd={isActive ? 'url(#arrow-gold)' : 'url(#arrow-dim)'}
                    style={{ transition: 'all 180ms ease' }}
                  />
                );
              })}

              {/* Center label */}
              <text
                x={cx}
                y={cy - 4}
                textAnchor="middle"
                fill="#E2BE63"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {data.proof?.cycleCount === 1 ? '1 GIANT LOOP' : `${data.proof?.cycleCount || '?'} LOOP(S)`}
              </text>
              <text
                x={cx}
                y={cy + 14}
                textAnchor="middle"
                fill="rgba(250,246,236,0.75)"
                fontSize="10"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {data.chain.length} participants
              </text>

              {/* Nodes */}
              {orderedNodes.map((node) => {
                const pos = posById.get(node.userId)!;
                const isGiver = hoveredGiverId === node.userId;
                const isTarget = activeEdge?.recipientId === node.userId;
                return (
                  <g
                    key={node.userId}
                    onMouseEnter={() => setHoveredGiverId(node.userId)}
                    onMouseLeave={() => setHoveredGiverId(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isGiver || isTarget ? 21 : 17}
                      fill={isGiver ? '#B1202F' : isTarget ? '#E2BE63' : '#1A483E'}
                      stroke={isGiver || isTarget ? '#FAF6EC' : '#E2BE63'}
                      strokeWidth={isGiver || isTarget ? 2.5 : 1.4}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 4}
                      textAnchor="middle"
                      fill={isTarget ? '#0F2E28' : '#FAF6EC'}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {getInitials(node.name)}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 min-h-[24px] text-center text-xs font-semibold text-[#F5E6BC]">
              {activeEdge
                ? `${activeEdge.giverName} → ${activeEdge.recipientName}${activeEdge.sharedTags.length ? ` (shared: ${activeEdge.sharedTags.join(', ')})` : ''}`
                : 'Hover any initials circle to spotlight the match'}
            </div>
          </div>

          {/* Right: Superlatives + Full Chain List + Proof Stamp */}
          <div className="space-y-5 lg:col-span-6">
            {data.superlatives.length > 0 && (
              <div>
                <h3 className="flex items-center gap-1.5 font-display text-lg font-bold text-[#0F2E28]">
                  <Award className="h-5 w-5 text-[#B1202F]" />
                  Holiday Superlatives
                </h3>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {data.superlatives.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-[#C8B48E] bg-[#F5EFE2] p-3.5 shadow-[2px_3px_0_rgba(15,46,40,0.08)]"
                    >
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#B1202F]">
                        {s.title}
                      </p>
                      <p className="mt-1 font-display text-base font-bold text-[#0F2E28]">
                        {s.winnerName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#50605B]">{s.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2E28]">
                Complete Gift Chain ({data.chain.length})
              </h3>
              <ul className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {data.chain.map((edge) => (
                  <li
                    key={edge.giverId}
                    onMouseEnter={() => setHoveredGiverId(edge.giverId)}
                    onMouseLeave={() => setHoveredGiverId(null)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 transition ${
                      hoveredGiverId === edge.giverId
                        ? 'border-[#B1202F] bg-[#B1202F]/8 font-bold'
                        : 'border-[#0F2E28]/12 bg-white'
                    }`}
                  >
                    <span className="text-[#0F2E28]">
                      <strong>{edge.giverName}</strong>{' '}
                      <span className="mx-1 text-[#B1202F]">→</span> {edge.recipientName}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#50605B]">
                      {edge.giftStatus.replace('_', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {data.proof && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#1A483E]/40 bg-[#E6F0F4]/65 px-3.5 py-2.5 font-mono text-[10px] text-[#0F2E28]">
                <span className="inline-flex items-center gap-1 font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#1A483E]" />
                  PROOF #{data.proof.proofHash}
                </span>
                <span>
                  {data.proof.solveTimeMs}ms · {data.proof.backtrackSteps} steps · affinity{' '}
                  {data.proof.affinityScore}
                </span>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
