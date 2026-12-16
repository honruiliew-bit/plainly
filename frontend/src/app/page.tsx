import Link from "next/link";
import Masthead from "@/components/Masthead";

const d = (ms: number) => ({ ["--d" as string]: ms });

const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.6" fill="none" />
  </svg>
);

const HOW = [
  ["01", "Money first", "Your money first", "Every story opens with what it means for your rent, prices, debt and pay, then what happened and why."],
  ["02", "Three times a day", "The stories that matter", "Each morning, afternoon and evening, the most important stories from more than 60 news sources, in plain words."],
  ["03", "Explain", "Explain anything", "Paste a headline, article or link you didn't follow. Plainly breaks it down and answers your follow-up questions."],
];

export default function Home() {
  return (
    <main className="min-h-screen">
      <Masthead size="hero">
        <Link href="/login" className="u text-paper/80 hover:text-paper">
          Sign in
        </Link>
        <Link href="/signup" className="step bg-vermilion text-white rounded-full px-4 py-2 font-medium hover:bg-[#D53A22]">
          Get started
        </Link>
      </Masthead>

      <section className="max-w-6xl mx-auto px-6 pt-10 sm:pt-14 pb-16 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-12">
        <div>
          <p className="up text-sm leading-relaxed" style={d(420)}>
            <span className="text-[11px] uppercase tracking-[0.14em] font-semibold text-mute mr-2">What the papers said</span>
            <span className="strike strike-in" style={d(700)}>
              Fed holds benchmark rate steady, signals data-dependent path as 10-year yield curve steepens
            </span>
          </p>
          <h1 className="mt-5 font-display opsz font-extrabold text-[clamp(60px,9vw,128px)] leading-[0.92] tracking-[-0.04em]">
            <span className="ln"><span style={d(500)}>Borrowing</span></span>
            <span className="ln"><span style={d(580)}>won&apos;t get</span></span>
            <span className="ln">
              <span style={d(660)}>
                <span className="hl hl-in" style={d(1250)}>cheaper yet.</span>
              </span>
            </span>
          </h1>
        </div>

        <div className="up self-end border-t-[6px] border-ink pt-4" style={d(900)}>
          <p className="font-display text-[17px] leading-[1.6]">
            That is the kind of headline Plainly writes. Every story starts with what it does to your rent, prices, loans
            and pay, then what happened and why.
          </p>
          <ul className="mt-5 pt-4 border-t border-line space-y-2.5 text-[15px]">
            <li className="flex gap-3">
              <span className="mt-[7px] h-2 w-2 rounded-full bg-bad shrink-0" />
              <span><strong>If you&apos;re buying a home:</strong> mortgage rates stay near today&apos;s level.</span>
            </li>
            <li className="flex gap-3">
              <span className="mt-[7px] h-2 w-2 rounded-full bg-good shrink-0" />
              <span><strong>If you have savings:</strong> high-yield accounts keep paying well.</span>
            </li>
          </ul>
          <Link href="/dashboard" className="step mt-6 flex items-center justify-center gap-2 bg-ink text-paper rounded-full py-3.5 font-medium hover:bg-black">
            Read today&apos;s stories <Arrow />
          </Link>
          <Link href="/signup" className="step mt-2.5 flex items-center justify-center rounded-full py-3.5 font-medium border border-ink/25 hover:border-ink">
            Explain a headline
          </Link>
        </div>
      </section>

      <section id="how" className="max-w-6xl mx-auto px-6 pb-20">
        <div className="grid sm:grid-cols-3 gap-8">
          {HOW.map(([n, kick, t, body], i) => (
            <div key={n} className="up border-t-4 border-ink pt-4" style={d(1050 + i * 60)}>
              <p className="font-display opsz font-extrabold text-[44px] leading-none tracking-[-0.03em] text-vermilion">{n}</p>
              <p className="mt-3 text-[11px] uppercase tracking-[0.14em] font-semibold text-mute">{kick}</p>
              <h2 className="mt-1.5 font-display text-[22px] font-semibold leading-tight tracking-[-0.01em]">{t}</h2>
              <p className="mt-2 text-mute text-[15px] leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-ink">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-sm text-mute">
          <span className="font-display text-xl text-ink tracking-tight">
            Plain<span className="text-vermilion">ly</span>
          </span>
          <span>Information, never financial advice.</span>
        </div>
      </footer>
    </main>
  );
}
