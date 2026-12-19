import { Link } from 'react-router-dom';
import { Gift, ShieldCheck, Cloud } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-[#D6B36A]/25 bg-[#4E111C] text-[#F8F6F3]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B91C2C] text-[#EFE2C1]">
                <Gift className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                SECRET SANTA, <span className="text-[#D6B36A]">SORTED</span>
              </span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#F8F6F3]/75">
              Fair matching, completely private reveals, wishlists, and effortless gift tracking —
              built for real holiday exchanges.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-semibold text-[#D6B36A]">Product</h4>
              <ul className="mt-3 space-y-2 text-[#F8F6F3]/75">
                <li>
                  <a href="/#how-it-works" className="transition hover:text-white">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="/#features" className="transition hover:text-white">
                    Features
                  </a>
                </li>
                <li>
                  <a href="/#privacy" className="transition hover:text-white">
                    Privacy &amp; Security
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-[#D6B36A]">Get Started</h4>
              <ul className="mt-3 space-y-2 text-[#F8F6F3]/75">
                <li>
                  <Link to="/register" className="transition hover:text-white">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition hover:text-white">
                    Login
                  </Link>
                </li>
                <li>
                  <Link to="/events/join" className="transition hover:text-white">
                    Join an Event
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#D6B36A]/25 bg-white/5 p-5 text-sm">
            <div className="flex items-center gap-2 font-semibold text-[#EFE2C1]">
              <ShieldCheck className="h-4 w-4 text-[#D6B36A]" />
              Privacy by Design
            </div>
            <p className="text-xs leading-relaxed text-[#F8F6F3]/75">
              Assignments stay sealed on the server — not even the event organizer can view the full
              match list.
            </p>
            <div className="flex items-center gap-2 pt-1 text-xs text-[#D6B36A]">
              <Cloud className="h-3.5 w-3.5" />
              AWS-Ready: Cognito · API Gateway · Lambda · DynamoDB
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-xs text-[#F8F6F3]/60 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} SECRET SANTA, SORTED. All rights reserved.</p>
          <p>Crafted for joyful, private Christmas gifting.</p>
        </div>
      </div>
    </footer>
  );
}
