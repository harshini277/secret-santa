import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Tag,
} from 'lucide-react';

const GUARANTEES = [
  {
    icon: Shuffle,
    badge: 'SOLVER',
    title: 'MRV Backtracking + Forward Checking',
    desc: 'Instead of blindly shuffling and retrying, our solver prioritizes the most constrained participant first and checks future feasibility before committing each pairing.',
  },
  {
    icon: GitBranch,
    badge: 'RULES',
    title: 'Mutual & One-Way Exclusions',
    desc: 'Supports both mutual exclusions (neither A → B nor B → A) and directed one-way rules (A cannot draw B, while B may still draw A), plus automatic minimal conflict suggestions when rules clash.',
  },
  {
    icon: RefreshCw,
    badge: 'CYCLE',
    title: 'Single Giant Loop (Hamiltonian Cycle)',
    desc: 'Optional mode using Warnsdorff-guided search that links every participant into one unbroken circular chain (A → B → C → … → A) with zero tiny A ↔ B mini-swaps.',
  },
  {
    icon: Tag,
    badge: 'AFFINITY',
    title: '2-Opt Vibe-Tag Optimization',
    desc: 'After finding a valid draw, the engine performs safe edge swaps to boost shared wishlist vibe tags (like #coffee or #books) without ever breaking self-match, exclusion, or single-cycle rules.',
  },
  {
    icon: ShieldCheck,
    badge: 'CORRECTNESS',
    title: 'Atomic Transactions & Proof Hash',
    desc: 'Draws commit in a single transaction guarded by optimistic matchVersion and status condition checks (409 on stale concurrent writes), producing a zero-leak SHA-256 commitment hash.',
  },
  {
    icon: Lock,
    badge: 'PRIVACY',
    title: 'Blind-by-Design Elf Post & Reveals',
    desc: 'Event endpoints return only aggregate gift progress counts. Recipients stay withheld until explicit seal break, and Elf Post strips all sender IDs server-side before returning messages.',
  },
];

const COMPARISON = [
  { feature: 'Prevents self-draws', hat: 'Manual redraw', basic: 'Yes', sorted: 'Guaranteed' },
  { feature: 'Mutual & one-way exclusions', hat: 'Painful', basic: 'Partial', sorted: 'Full + Conflict Hints' },
  { feature: 'One unbroken gift circle', hat: 'Luck only', basic: 'Rarely', sorted: 'Optional Guarantee' },
  { feature: 'Shared-interest matching', hat: 'No', basic: 'No', sorted: '2-Opt Tag Boost' },
  { feature: 'Mid-December dropout fix', hat: 'Start over', basic: 'Full redraw', sorted: '1–3 Edge Repair' },
  { feature: 'Anonymous two-way Q&A', hat: 'No', basic: 'Rarely', sorted: 'Built-in Elf Post' },
  { feature: 'Host cannot peek at matches', hat: 'No', basic: 'Often leaks', sorted: 'Server-enforced' },
  { feature: 'Safe under simultaneous requests', hat: 'N/A', basic: 'Race-prone', sorted: 'Optimistic Locks' },
];

export function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="kraft-panel relative overflow-hidden rounded-3xl p-8 sm:p-10">
        <div className="airmail-trim absolute inset-x-0 top-0 h-2" />
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F2E28]/20 bg-[#FAF6EC] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#B1202F]">
            <Sparkles className="h-3.5 w-3.5" />
            Behind the Scenes · Dispatch Room
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-5xl">
            How Every Draw Stays{' '}
            <span className="font-editorial text-[1.12em] font-normal italic text-[#B1202F]">
              Fair &amp; Spoiler-Free
            </span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#4C3E27] sm:text-base">
            We keep the everyday exchange simple and joyful on the surface — and do the careful
            constraint math, privacy isolation, and concurrency protection quietly behind the
            scenes.
          </p>
        </div>
      </div>

      {/* Engine Cards */}
      <section className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {GUARANTEES.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="paper-card rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="rounded-md border border-[#0F2E28]/15 bg-[#E6F0F4] px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.14em] text-[#0F2E28]">
                  {item.badge}
                </span>
                <Icon className="h-5 w-5 text-[#B1202F]" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-[#0F2E28]">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#50605B]">{item.desc}</p>
            </div>
          );
        })}
      </section>

      {/* Dropout Repair Mini Explainer */}
      <section className="mt-12 paper-card rounded-3xl p-7 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#1A483E]">
              Minimal-Disruption Repair
            </span>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#0F2E28] sm:text-3xl">
              What Happens When Someone Drops Out?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#50605B]">
              Instead of forcing everyone to return gifts and start over, our repair planner tries
              the smallest safe patch in order:
            </p>
          </div>
          <span className="postmark h-16 w-16 rotate-6 flex-col border-[#1A483E]/55 text-[8px] font-bold text-[#1A483E]">
            <span>1 → 2</span>
            <span>→ 3</span>
          </span>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {[
            { step: '01 · 1-Edge Bridge', text: 'Connect the dropout’s Santa directly to their recipient (1 person changes).' },
            { step: '02 · 2-Edge Swap', text: 'If that direct edge is blocked, swap cleanly with 1 preserved pair (2 change).' },
            { step: '03 · 3-Edge Swap', text: 'Search deterministic 2-pair swaps to keep almost everyone untouched (3 change).' },
            { step: '04 · Safe Fallback', text: 'Only ask the host to confirm a full redraw when no partial fix exists.' },
          ].map((box) => (
            <div
              key={box.step}
              className="rounded-2xl border border-dashed border-[#0F2E28]/25 bg-[#F5EFE2] p-4"
            >
              <p className="font-mono text-[10px] font-bold uppercase text-[#B1202F]">{box.step}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#172321]">{box.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Comparison Table */}
      <section className="mt-12 paper-card overflow-hidden rounded-3xl">
        <div className="border-b border-[#0F2E28]/12 bg-[#0F2E28] px-6 py-5 text-[#FAF6EC]">
          <h2 className="font-display text-2xl font-extrabold">
            Hat Draw vs. Secret Santa, Sorted
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#0F2E28]/12 bg-[#F5EFE2] font-mono text-[11px] uppercase tracking-[0.1em] text-[#50605B]">
                <th className="px-6 py-3.5">Capability</th>
                <th className="px-6 py-3.5">Paper in a Hat</th>
                <th className="px-6 py-3.5">Basic Draw App</th>
                <th className="px-6 py-3.5 text-[#0F2E28]">Secret Santa, Sorted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F2E28]/10">
              {COMPARISON.map((row) => (
                <tr key={row.feature} className="hover:bg-[#E6F0F4]/35">
                  <td className="px-6 py-3.5 font-semibold text-[#0F2E28]">{row.feature}</td>
                  <td className="px-6 py-3.5 text-[#50605B]">{row.hat}</td>
                  <td className="px-6 py-3.5 text-[#50605B]">{row.basic}</td>
                  <td className="px-6 py-3.5 font-bold text-[#1A483E]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-[#1A483E]" />
                      {row.sorted}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom CTA */}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <Link
          to="/events/new"
          className="inline-flex items-center gap-2 rounded-full border-2 border-[#821420] bg-[#B1202F] px-7 py-3 text-sm font-bold text-white shadow-[3px_4px_0_#0F2E28] transition hover:-translate-y-0.5"
        >
          <Mail className="h-4 w-4" />
          Plan an Exchange
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/dashboard"
          className="rounded-full border border-[#0F2E28]/25 bg-white px-6 py-3 text-sm font-bold text-[#0F2E28] hover:border-[#0F2E28]"
        >
          Go to Post Office
        </Link>
      </div>
    </div>
  );
}
