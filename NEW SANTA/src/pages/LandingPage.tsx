import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Gift,
  Heart,
  Lock,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Ticket,
  CheckCircle2,
  EyeOff,
  Server,
  KeyRound,
  PackageCheck,
} from 'lucide-react';
import { GiftIllustration } from '../components/GiftIllustration';
import { Snowfall } from '../components/Snowfall';
import { useAuth } from '../context/AuthContext';

const STEPS = [
  {
    number: '01',
    icon: Ticket,
    title: 'Create or Join an Event',
    description:
      'Set your gift budget, exchange date, and house rules — then share a unique join code so friends hop in effortlessly.',
  },
  {
    number: '02',
    icon: Shuffle,
    title: 'Get Your Secret Santa Match',
    description:
      'Our smart backend algorithm pairs everyone fairly while honoring restricted pairs, then seals every match privately.',
  },
  {
    number: '03',
    icon: Gift,
    title: 'Surprise Someone with a Gift!',
    description:
      'Unwrap your reveal, browse your recipient’s private wishlist, and track your gift from purchased to delivered.',
  },
];

const FEATURES = [
  {
    icon: Shuffle,
    title: 'Smart Restricted-Pair Matching',
    description:
      'Keep couples, roommates, or siblings from drawing each other using randomized backtracking validation.',
    accent: 'text-[#B91C2C] bg-[#B91C2C]/10',
  },
  {
    icon: EyeOff,
    title: 'Sealed Private Reveals',
    description:
      'Nobody sees the full match list — not even the organizer. Your recipient stays hidden until you unwrap.',
    accent: 'text-[#781D2D] bg-[#781D2D]/10',
  },
  {
    icon: Heart,
    title: 'Recipient-Only Wishlists',
    description:
      'Share sizes, favorite ideas, and links once. Only your assigned Secret Santa can read your wishlist.',
    accent: 'text-[#245B45] bg-[#245B45]/10',
  },
  {
    icon: RefreshCw,
    title: 'Graceful Dropout Rematching',
    description:
      'If someone cancels after matching, our engine repairs only the affected matches and keeps everyone else intact.',
    accent: 'text-[#785915] bg-[#D6B36A]/22',
  },
  {
    icon: PackageCheck,
    title: 'Anonymous Gift Tracking',
    description:
      'Mark gifts as purchased, ready, or delivered while event progress stays aggregated — zero spoilers.',
    accent: 'text-[#245B45] bg-[#245B45]/10',
  },
  {
    icon: Sparkles,
    title: 'Instant Join Codes & Controls',
    description:
      'Share an 8-character code, manage settings before matching, perform authorized redraws, and close cleanly.',
    accent: 'text-[#B91C2C] bg-[#B91C2C]/10',
  },
];

const GARLAND_BULBS = Array.from({ length: 16 }, (_, i) => i);

export function LandingPage() {
  const { user } = useAuth();
  const createHref = user ? '/events/new' : '/register?next=/events/new';
  const joinHref = user ? '/events/join' : '/login?next=/events/join';

  return (
    <div id="home" className="overflow-x-clip">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#6C1826] via-[#781D2D] to-[#4E111C] text-white">
        {/* Efficient canvas snowfall */}
        <Snowfall variant="dark" density="normal" />

        {/* Soft ambient radial glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-16 h-80 w-80 rounded-full bg-[#B91C2C]/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full bg-[#D6B36A]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-[#245B45]/28 blur-3xl"
        />

        {/* Delicate glowing Christmas fairy lights garland */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-10 flex w-full items-start justify-around border-b border-[#D6B36A]/15 px-2 pt-2.5"
        >
          {GARLAND_BULBS.map((i) => (
            <span
              key={i}
              className="animate-twinkle block h-2 w-2 rounded-full bg-[#EFE2C1] shadow-[0_0_10px_2px_rgba(214,179,106,0.75)]"
              style={{
                animationDelay: `${(i % 5) * 0.6}s`,
                marginTop: i % 2 === 0 ? '0px' : '5px',
              }}
            />
          ))}
        </div>

        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:pb-24 lg:pt-16">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6B36A]/45 bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#EFE2C1] backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#D6B36A]" />
              Private &middot; Fair &middot; AWS-Ready Secret Santa
            </div>

            <h1 className="mt-6 font-display text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[58px]">
              Make Christmas{' '}
              <span className="italic text-[#EFE2C1]">Magical.</span>
              <br />
              Let the Gifting Begin!
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#F8F6F3]/85 sm:text-lg">
              Forget folded paper scraps and awkward spoiler emails.{' '}
              <strong className="font-semibold text-white">SECRET SANTA, SORTED</strong> handles
              smart matching, restricted pairs, private reveals, wishlists, and gift tracking — all
              in one warm, festive home.
            </p>

            <div className="mt-9 flex flex-col gap-3.5 sm:flex-row sm:items-center">
              <Link
                to={createHref}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B91C2C] px-7 py-3.5 text-sm font-semibold text-white shadow-[0_10px_28px_-6px_rgba(185,28,44,0.75)] ring-1 ring-white/20 transition hover:bg-[#9F1624] hover:scale-[1.01]"
              >
                Create Your Event
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={joinHref}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#EFE2C1]/45 bg-white/10 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition hover:border-[#D6B36A] hover:bg-white/16"
              >
                <Ticket className="h-4 w-4 text-[#EFE2C1]" />
                Join an Event
              </Link>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs font-medium text-[#EFE2C1]/85">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D6B36A]" />
                Zero duplicate matches
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D6B36A]" />
                Restricted pairs built in
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D6B36A]" />
                No organizer peeking
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <GiftIllustration />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="relative bg-[#F8F6F3] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#B91C2C]">
              Simple from invite to unwrap
            </span>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#781D2D] sm:text-4xl">
              How It Works
            </h2>
            <p className="mt-3 text-base text-[#5F5456]">
              Three effortless steps to run a fair, joyful Secret Santa exchange for friends,
              families, or hackathon teams.
            </p>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="festive-card festive-card-hover relative rounded-3xl p-7"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B91C2C] to-[#781D2D] text-[#EFE2C1] shadow-sm">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-display text-3xl font-bold text-[#D6B36A]/70">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-xl font-semibold text-[#1F1A1B]">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#5F5456]">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="border-y border-[#E8E1D7] bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#245B45]">
                Built for real holiday chaos
              </span>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#781D2D] sm:text-4xl">
                Thoughtful Features, Zero Spreadsheets
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#5F5456]">
              From last-minute dropouts to strict household exclusions, every tricky edge case is
              solved securely on the server.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="festive-card-hover rounded-3xl border border-[#EAE2D6] bg-[#F8F6F3]/65 p-6"
                >
                  <span className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${f.accent}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-semibold text-[#1F1A1B]">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5F5456]">{f.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Privacy & Security Section */}
      <section id="privacy" className="relative bg-[#F8F6F3] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[2rem] border border-[#D6B36A]/35 bg-gradient-to-br from-[#245B45] via-[#1E4C39] to-[#16382A] p-8 text-white shadow-xl sm:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#D6B36A]/18 blur-3xl"
            />
            <div className="relative z-10 grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#D6B36A]/45 bg-white/10 px-3.5 py-1 text-xs font-semibold text-[#EFE2C1]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#D6B36A]" />
                  Privacy &amp; Cloud Security
                </div>
                <h2 className="mt-4 font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">
                  The Secret Stays Secret — Even from the Organizer.
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#F8F6F3]/85 sm:text-base">
                  Every match runs inside a protected backend API and is stored individually under
                  its giver&apos;s key. There is no public endpoint, no frontend assignment array,
                  and no way to peek at someone else&apos;s recipient or wishlist.
                </p>
              </div>

              <div className="space-y-3.5 lg:col-span-5">
                {[
                  {
                    icon: KeyRound,
                    title: 'Amazon Cognito JWT Auth',
                    text: 'Passwords never touch DynamoDB. Every API route verifies signed JWT tokens.',
                  },
                  {
                    icon: Lock,
                    title: 'Single-Assignment Isolation',
                    text: 'Keyed as ASSIGN#<giverId> so queries physically return only your match.',
                  },
                  {
                    icon: Server,
                    title: 'AWS SAM Serverless Stack',
                    text: 'API Gateway, Lambda, and DynamoDB with least-privilege IAM permissions.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3.5 rounded-2xl border border-white/12 bg-white/8 p-4 backdrop-blur-xs"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D6B36A]/20 text-[#EFE2C1]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">{item.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#F8F6F3]/75">
                          {item.text}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom CTA */}
          <div className="mt-16 text-center">
            <h3 className="font-display text-2xl font-semibold text-[#781D2D] sm:text-3xl">
              Ready to sort your Secret Santa in two minutes?
            </h3>
            <p className="mx-auto mt-2.5 max-w-lg text-sm text-[#5F5456]">
              Create your free holiday event, invite your crew with one code, and let the magic do
              the rest.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                to={createHref}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B91C2C] px-7 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#9F1624]"
              >
                Create Your Event
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-full border border-[#D6B36A] bg-white px-7 py-3.5 text-sm font-semibold text-[#781D2D] transition hover:bg-[#F8F6F3]"
              >
                {user ? 'Go to Dashboard' : 'Sign In'}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
