import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Gift,
  Heart,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Tag,
  Ticket,
} from 'lucide-react';
import { Snowfall } from '../components/Snowfall';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { useToast } from '../components/Toast';

const STEPS = [
  {
    stamp: 'STAMP 01',
    icon: Ticket,
    title: 'Post an Exchange',
    description:
      'Pick a budget, date, and optional "Single Giant Loop" rule. Share a crisp postal join code with your crew.',
    tilt: '-rotate-1',
  },
  {
    stamp: 'STAMP 02',
    icon: Shuffle,
    title: 'Smart Sorting Engine',
    description:
      'MRV backtracking + one-way or mutual exclusions + 2-opt vibe tag matching seals every dispatch with a SHA-256 proof hash.',
    tilt: 'rotate-1',
  },
  {
    stamp: 'STAMP 03',
    icon: Mail,
    title: 'Break Wax & Elf Post',
    description:
      'Tear open your kraft envelope, ask secret questions via anonymous Elf Post, and end with the Big Reveal chain graph!',
    tilt: '-rotate-[0.6deg]',
  },
];

const POSTCARDS = [
  {
    icon: Shuffle,
    tag: 'ALGORITHM',
    title: 'Mutual & One-Way Rules',
    desc: 'Stop couples mutually OR block a single direction (A → B only). Minimal conflict diagnostics tell you the exact rule to relax if trapped.',
    color: 'bg-[#E6F0F4]',
  },
  {
    icon: ShieldCheck,
    tag: 'CORRECTNESS',
    title: 'Atomic Proof Certificate',
    desc: 'Every draw commits transactionally with optimistic version locks and emits a zero-leak SHA-256 proof hash, cycle count, and solve time.',
    color: 'bg-[#F5E6BC]/55',
  },
  {
    icon: Tag,
    tag: 'AFFINITY',
    title: 'Vibe-Tag 2-Opt Matching',
    desc: 'Tag your wishlist (#coffee, #books, #plants). Our solver swaps valid edges to boost shared interests without ever breaking restrictions.',
    color: 'bg-[#FAF6EC]',
  },
  {
    icon: EyeOff,
    tag: 'PRIVACY',
    title: 'Wax-Sealed Reveals',
    desc: 'Not even the organizer can peek at the full list. Your recipient stays sealed server-side until you crack the cranberry wax stamp.',
    color: 'bg-[#FAF6EC]',
  },
  {
    icon: Mail,
    tag: 'INTERACTIVE',
    title: 'Anonymous Elf Post Q&A',
    desc: 'Send secret size, snack, or color questions right inside the event. Replies strip all sender IDs server-side — pure magic.',
    color: 'bg-[#E6F0F4]',
  },
  {
    icon: RefreshCw,
    tag: 'REPAIR',
    title: '1/2/3-Edge Dropout Fix',
    desc: 'If someone drops out mid-December, we patch only the 1–3 broken edges and keep everyone else’s wrapped gifts untouched.',
    color: 'bg-[#F5E6BC]/55',
  },
];

const BULB_COUNT = 14;

export function LandingPage() {
  const { user, authMode } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [seedingDemo, setSeedingDemo] = useState(false);

  const createHref = user ? '/events/new' : '/register?next=/events/new';
  const joinHref = user ? '/events/join' : '/login?next=/events/join';

  const handleTryDemo = async () => {
    if (!user) {
      navigate('/register?next=/dashboard');
      return;
    }
    setSeedingDemo(true);
    try {
      const res = await api.seedDemoEvent();
      toast.success('Demo Nordic party ready! Crack your wax seal inside.');
      navigate(`/events/${res.event.eventId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create demo event.');
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div id="home" className="overflow-x-clip">
      {/* Nordic Night Pine Hero with Layered Snowy Treeline */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0C2621] via-[#123830] to-[#1A483E] text-[#FAF6EC]">
        <Snowfall variant="dark" density="normal" />

        {/* Overhead Fairy Lights String */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-10 mx-auto flex max-w-6xl items-start justify-around px-2 pt-0"
        >
          {Array.from({ length: BULB_COUNT }, (_, i) => {
            const colors = ['#E2BE63', '#FAF6EC', '#D94B5A', '#E2BE63'];
            const c = colors[i % colors.length];
            return (
              <div key={i} className="flex flex-col items-center">
                <span className="h-3 w-px bg-[#E2BE63]/45" />
                <span
                  className="animate-twinkle h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: c,
                    boxShadow: `0 0 10px ${c}`,
                    animationDelay: `${(i % 5) * 0.45}s`,
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 pb-28 pt-10 sm:px-6 md:grid-cols-12 md:pb-32 md:pt-14 lg:px-8">
          {/* Copy Column */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="md:col-span-7"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E2BE63]/45 bg-[#FAF6EC]/10 px-3.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#F5E6BC]">
              <Sparkles className="h-3.5 w-3.5 text-[#E2BE63]" />
              Nordic Postal Edition · Zero Spoilers
            </span>

            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
              The Most{' '}
              <span className="font-editorial text-[1.14em] font-normal italic text-[#E2BE63]">
                Delightful
              </span>
              <br />
              Secret Santa Post Office.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#E6F0F4]/85 sm:text-lg">
              Smart constraint matching with single-cycle loops, vibe-tag affinity optimization,
              wax-seal envelope reveals, anonymous Elf Post Q&amp;A, and a post-exchange Big Reveal
              ceremony.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={createHref}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#091D19] bg-[#B1202F] px-7 py-3.5 text-sm font-bold text-[#FAF6EC] shadow-[3px_4px_0_#E2BE63] transition hover:-translate-y-0.5 hover:shadow-[4px_6px_0_#E2BE63]"
              >
                <Gift className="h-4 w-4" />
                Start an Exchange
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to={joinHref}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#FAF6EC]/40 bg-[#FAF6EC]/10 px-6 py-3.5 text-sm font-bold text-[#FAF6EC] backdrop-blur-xs transition hover:border-[#E2BE63] hover:bg-[#FAF6EC]/18"
              >
                <Ticket className="h-4 w-4 text-[#E2BE63]" />
                Join with Code
              </Link>

              {authMode === 'local' && (
                <button
                  type="button"
                  disabled={seedingDemo}
                  onClick={handleTryDemo}
                  className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#E2BE63]/75 bg-transparent px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#F5E6BC] transition hover:bg-[#E2BE63]/15 disabled:opacity-60"
                >
                  {seedingDemo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#E2BE63]" />
                  )}
                  Try Instant Demo
                </button>
              )}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] text-[#E6F0F4]/75">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E2BE63]" />
                SHA-256 Proof Hash
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E2BE63]" />
                1-Loop Guarantee
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E2BE63]" />
                Atomic Concurrency Locks
              </span>
            </div>
          </motion.div>

          {/* Interactive Kraft Envelope Showcase */}
          <motion.div
            initial={{ opacity: 0, rotate: -3, y: 20 }}
            animate={{ opacity: 1, rotate: -1.5, y: 0 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="flex justify-center md:col-span-5"
          >
            <div className="kraft-panel animate-float-slow relative w-full max-w-sm overflow-hidden rounded-2xl p-6 text-[#172321]">
              <div className="airmail-trim absolute inset-x-0 top-0 h-2.5" />
              <div className="airmail-trim absolute inset-x-0 bottom-0 h-2.5" />

              <div className="mt-2 flex items-start justify-between">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5B492C]">
                  AIRMAIL · DEC 2026
                  <br />
                  PRIORITY PARCEL
                </div>
                <div className="postmark h-14 w-14 rotate-12 flex-col border-[#B1202F]/65 text-[8px] font-bold text-[#B1202F]">
                  <span>FJORD</span>
                  <span className="text-[10px]">POST</span>
                </div>
              </div>

              <div className="my-7 text-center">
                <div className="wax-seal mx-auto flex h-24 w-24 flex-col items-center justify-center gap-1 text-[#FAF6EC]">
                  <Gift className="h-7 w-7" />
                  <span className="font-mono text-[9px] font-bold uppercase tracking-[0.18em]">
                    Sealed
                  </span>
                </div>
                <p className="mt-4 font-display text-xl font-bold text-[#0F2E28]">
                  Top-Secret Recipient
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B492C]">
                  Single Cycle · Affinity +8 · Proof #9f2a4c
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-[#0F2E28]/25 bg-[#FAF6EC]/85 p-3 text-center text-[11px] font-semibold text-[#0F2E28]">
                <Heart className="mr-1 inline h-3.5 w-3.5 text-[#B1202F]" />
                “Psst — do you like cardamom coffee or hot cocoa?”
              </div>
            </div>
          </motion.div>
        </div>

        {/* Layered Snowy Pine Skyline Divider */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 h-20 w-full sm:h-28"
        >
          <path
            d="M0,90 Q180,35 360,72 T720,62 T1080,82 T1440,56 L1440,120 L0,120 Z"
            fill="#143A32"
          />
          <g fill="#0E2C26">
            <polygon points="90,92 110,46 130,92" />
            <polygon points="120,96 144,38 168,96" />
            <polygon points="280,90 296,52 312,90" />
            <polygon points="520,92 544,40 568,92" />
            <polygon points="555,95 574,56 593,95" />
            <polygon points="880,90 906,36 932,90" />
            <polygon points="920,94 940,54 960,94" />
            <polygon points="1180,92 1206,42 1232,92" />
            <polygon points="1310,94 1332,50 1354,94" />
          </g>
          <path
            d="M0,98 Q240,68 480,94 T960,88 T1440,94 L1440,120 L0,120 Z"
            fill="#F5EFE2"
          />
        </svg>
      </section>

      {/* How It Works — Tilted Postage Stamps */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#B1202F]">
            Three Postal Stops
          </span>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
            How the{' '}
            <span className="font-editorial text-[1.15em] font-normal italic text-[#B1202F]">
              Holiday Express
            </span>{' '}
            Works
          </h2>
        </div>

        <div className="mt-12 grid gap-7 md:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.stamp}
                className={`stamp-frame paper-card-hover rounded-2xl p-7 ${step.tilt}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#B1202F]">
                    {step.stamp}
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#0F2E28]/15 bg-[#0F2E28] text-[#E2BE63]">
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
                <h3 className="mt-5 font-display text-xl font-bold text-[#0F2E28]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#50605B]">{step.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Crafted Features — Postcard Wall */}
      <section id="features" className="border-t border-[#0F2E28]/12 bg-[#E6F0F4]/45 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#1A483E]">
                Engineered For Fairness &amp; Joy
              </span>
              <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
                Built Beyond a{' '}
                <span className="font-editorial text-[1.15em] font-normal italic text-[#B1202F]">
                  Hat Draw
                </span>
              </h2>
            </div>
            <Link
              to={createHref}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#B1202F] hover:underline"
            >
              Launch your first exchange
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {POSTCARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className={`paper-card paper-card-hover flex flex-col justify-between rounded-2xl p-6 ${card.color}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#0F2E28]/15 bg-white/80 px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.14em] text-[#0F2E28]">
                        {card.tag}
                      </span>
                      <Icon className="h-5 w-5 text-[#B1202F]" />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-[#0F2E28]">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#43534E]">{card.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
