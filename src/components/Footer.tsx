import { Link } from 'react-router-dom';
import { Mail, ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="relative mt-auto border-t border-[#0F2E28]/15 bg-[#0F2E28] text-[#FAF6EC]">
      <div className="airmail-trim h-1.5 w-full opacity-85" />
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 py-10 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="postmark h-12 w-12 -rotate-12 text-[10px] font-bold text-[#E2BE63]">
            N.P.
            <br />
            26
          </span>
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-[#FAF6EC]">
              Secret Santa,{' '}
              <span className="font-editorial text-xl font-normal italic text-[#E2BE63]">
                Sorted
              </span>
            </p>
            <p className="mt-0.5 text-xs text-[#E6F0F4]/70">
              Hand-stamped Nordic postal exchanges · Zero spoilers guaranteed
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-[#E6F0F4]/80">
          <Link to="/how-it-works" className="inline-flex items-center gap-1.5 underline-offset-4 hover:text-[#E2BE63] hover:underline">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E2BE63]" />
            Behind the Scenes
          </Link>
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-[#E2BE63]" />
            Secret Elf Post
          </span>
          <Link to="/dashboard" className="underline-offset-4 hover:text-[#E2BE63] hover:underline">
            Post Office
          </Link>
        </div>
      </div>
    </footer>
  );
}
