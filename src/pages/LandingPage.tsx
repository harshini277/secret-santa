import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  EyeOff,
  Gift,
  Heart,
  Loader2,
  Mail,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { Snowfall } from '../components/Snowfall';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { useToast } from '../components/Toast';

const STEPS = [
  {
    stamp: 'STEP 01',
    icon: Ticket,
    title: 'Invite Your Favorite People',
    description:
      'Set a gift budget and exchange date, then send one cozy invite code to family, friends, or teammates.',
    tilt: '-rotate-1',
  },
  {
    stamp: 'STEP 02',
    icon: Gift,
    title: 'Break Your Wax Seal',
    description:
      'When everyone is in, we draw names fairly behind closed doors. Tap your envelope to unwrap your secret match alone.',
    tilt: 'rotate-1',
  },
  {
    stamp: 'STEP 03',
    icon: PartyPopper,
    title: 'Shop, Chat & Big Reveal',
    description:
      'Check their wishlist, ask sneaky anonymous questions with Elf Post, and end the party by unveiling the whole gift chain!',
    tilt: '-rotate-[0.6deg]',
  },
];

const ORGANIZER_PERKS = [
  {
    icon: Users,
    title: 'Keep Couples & Siblings Apart',
    desc: 'Set simple “don’t pair” rules — either both ways or just one direction — without ever seeing who ends up together.',
  },
  {
    icon: RefreshCw,
    title: 'No-Drama Last-Minute Dropouts',
    desc: 'If someone cancels mid-December, we smoothly fix only the affected gifts so nobody else has to return what they bought.',
  },
  {
    icon: PartyPopper,
    title: 'Host the After-Party Reveal',
    desc: 'Once presents are unwrapped, flip one switch to unlock the full gift circle and fun holiday awards for everyone.',
  },
];

const PARTICIPANT_PERKS = [
  {
    icon: EyeOff,
    title: 'Truly Private Unwrapping',
    desc: 'Not even the host can peek. Your envelope stays wax-sealed until the exact moment you open it on your screen.',
  },
  {
    icon: Heart,
    title: 'Wishlists Only Your Santa Sees',
    desc: 'Share sizes, favorite treats, cozy interests, and links once. Only the person buying your gift gets to read them.',
  },
  {
    icon: Mail,
    title: 'Secret Elf Post Q&A',
    desc: 'Need to ask “sweet or salty?” or “M or L?” Send a quick anonymous note right inside the event without blowing your cover.',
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
      toast.success('Your sample holiday party is ready! Break the wax seal inside.');
      navigate(`/events/${res.event.eventId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open sample party.');
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div id="home" className="overflow-x-clip">
      {/* Nordic Night Pine Hero */}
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
              Winter Gift Exchange · Zero Spoilers
            </span>

            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Gift Exchanges That Feel Like{' '}
              <span className="font-editorial text-[1.15em] font-normal italic text-[#E2BE63]">
                Holiday Mail.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#E6F0F4]/85 sm:text-lg">
              Plan Secret Santa with zero awkward re-draws, zero peeked spreadsheets, and way more
              fun — from cracking open your wax-sealed match to sneaky anonymous Elf Post notes and
              a big reveal after everyone unwraps!
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={createHref}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#091D19] bg-[#B1202F] px-7 py-3.5 text-sm font-bold text-[#FAF6EC] shadow-[3px_4px_0_#E2BE63] transition hover:-translate-y-0.5 hover:shadow-[4px_6px_0_#E2BE63]"
              >
                <Gift className="h-4 w-4" />
                Plan an Exchange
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
                  Try a Sample Party
                </button>
              )}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] text-[#E6F0F4]/78">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E2BE63]" />
                Even Hosts Can’t Peek
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E2BE63]" />
                Wishlists &amp; Elf Post Included
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E2BE63]" />
                Takes 60 Seconds
              </span>
            </div>
          </motion.div>

          {/* Kraft Envelope Preview */}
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
                  WINTER POST · DEC 2026
                  <br />
                  OPEN ALONE
                </div>
                <div className="postmark h-14 w-14 rotate-12 flex-col border-[#B1202F]/65 text-[8px] font-bold text-[#B1202F]">
                  <span>NORTH</span>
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
                  A Special Surprise Awaits
                </p>
                <p className="mt-1 text-xs text-[#5B492C]">
                  Your secret match is tucked safely inside.
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-[#0F2E28]/25 bg-[#FAF6EC]/85 p-3 text-center text-[11px] font-semibold text-[#0F2E28]">
                <Heart className="mr-1 inline h-3.5 w-3.5 text-[#B1202F]" />
                “Psst — do you prefer cozy socks or cardamom coffee?”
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

      {/* Three Simple Steps */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#B1202F]">
            Simple &amp; Joyful
          </span>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
            Ready in{' '}
            <span className="font-editorial text-[1.15em] font-normal italic text-[#B1202F]">
              Three Festive Steps
            </span>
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

      {/* Dual Experience: For Participants & For Organizers */}
      <section id="features" className="border-t border-[#0F2E28]/12 bg-[#E6F0F4]/45 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#1A483E]">
              Made For The Whole Group
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-[#0F2E28] sm:text-4xl">
              Pure Fun for{' '}
              <span className="font-editorial text-[1.15em] font-normal italic text-[#B1202F]">
                Everyone
              </span>{' '}
              at the Party
            </h2>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-2">
            {/* Participants Column */}
            <div className="paper-card rounded-3xl p-7 sm:p-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B1202F]/12 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#B1202F]">
                <Gift className="h-3.5 w-3.5" />
                For Participants
              </span>
              <h3 className="mt-3 font-display text-2xl font-extrabold text-[#0F2E28]">
                A Gift Exchange You’ll Actually Love
              </h3>
              <ul className="mt-6 space-y-5">
                {PARTICIPANT_PERKS.map((perk) => {
                  const Icon = perk.icon;
                  return (
                    <li key={perk.title} className="flex items-start gap-3.5">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF6EC] border border-[#0F2E28]/15 text-[#B1202F]">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <p className="font-bold text-[#0F2E28]">{perk.title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-[#50605B]">{perk.desc}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Organizers Column */}
            <div className="paper-card rounded-3xl bg-[#F5E6BC]/35 p-7 sm:p-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2E28] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#E2BE63]">
                <Crown className="h-3.5 w-3.5" />
                For Organizers
              </span>
              <h3 className="mt-3 font-display text-2xl font-extrabold text-[#0F2E28]">
                Zero Spreadsheets, Zero Stress
              </h3>
              <ul className="mt-6 space-y-5">
                {ORGANIZER_PERKS.map((perk) => {
                  const Icon = perk.icon;
                  return (
                    <li key={perk.title} className="flex items-start gap-3.5">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-[#0F2E28]/15 text-[#1A483E]">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <p className="font-bold text-[#0F2E28]">{perk.title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-[#50605B]">{perk.desc}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Gentle CTA Banner to Behind the Scenes page */}
          <div className="mt-12 flex flex-col items-center justify-between gap-4 rounded-2xl border border-dashed border-[#0F2E28]/25 bg-[#FAF6EC] px-6 py-5 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F2E28] text-[#E2BE63]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-lg font-bold text-[#0F2E28]">
                  Curious how we keep every draw fair &amp; private?
                </p>
                <p className="text-xs text-[#50605B]">
                  Peek behind the curtain to see how matching rules, dropout fixes, and secret
                  mailboxes work.
                </p>
              </div>
            </div>
            <Link
              to="/how-it-works"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-[#0F2E28] bg-white px-5 py-2.5 text-xs font-extrabold text-[#0F2E28] shadow-[2px_3px_0_#0F2E28] transition hover:-translate-y-0.5"
            >
              Behind the Scenes
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
