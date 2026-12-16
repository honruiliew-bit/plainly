import Link from "next/link";

/** The paper's masthead: an ink band with the two-colour wordmark, the date and the actions, over a red rule. */
export default function Masthead({
  size = "app",
  links,
  home,
  tagline = "What today's news means for your money, in plain English.",
  children,
}: {
  size?: "hero" | "app";
  links?: React.ReactNode;
  home?: React.ReactNode;
  tagline?: string;
  children?: React.ReactNode;
}) {
  const date = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const hero = size === "hero";
  if (!hero) {
    // The app: home on the left, the wordmark centred like a front page, the account on the right, then the three features.
    return (
      <header>
        <div className="bg-ink text-paper">
          <div className="max-w-6xl mx-auto px-6 grid grid-cols-[1fr_auto_1fr] items-center h-[76px] sm:h-[88px]">
            <div className="up" style={{ ["--d" as string]: 300 }}>{home}</div>
            <Link href="/dashboard" aria-label="Plainly home" className="font-display opsz font-extrabold leading-[0.8] tracking-[-0.05em] text-[38px] sm:text-[48px]">
              <span className="ln">
                <span style={{ ["--d" as string]: 0 }}>
                  Plain<span className="text-vermilion">ly</span>
                </span>
              </span>
            </Link>
            <div className="up justify-self-end flex items-center text-sm" style={{ ["--d" as string]: 360 }}>{children}</div>
          </div>
        </div>
        <div className="draw h-1.5 bg-vermilion" style={{ ["--d" as string]: 200 }} />
        {links && (
          <nav aria-label="Main" className="border-b-[3px] border-double border-ink">
            <div className="max-w-6xl mx-auto px-2 sm:px-6 flex justify-center pt-0.5">{links}</div>
          </nav>
        )}
      </header>
    );
  }
  return (
    <header>
      <div className="bg-ink text-paper">
        <div
          className={`max-w-6xl mx-auto px-6 grid items-end gap-x-8 gap-y-4 ${
            hero ? "pt-8 pb-6 sm:grid-cols-[auto_1fr_auto]" : "py-4 grid-cols-[auto_1fr_auto]"
          }`}
        >
          <Link
            href={hero ? "/" : "/dashboard"}
            aria-label="Plainly home"
            className={`font-display opsz font-extrabold leading-[0.8] tracking-[-0.05em] ${
              hero ? "text-[clamp(88px,13vw,184px)]" : "text-[40px] sm:text-[52px]"
            }`}
          >
            <span className="ln">
              <span style={{ ["--d" as string]: 0 }}>
                Plain<span className="text-vermilion">ly</span>
              </span>
            </span>
          </Link>
          <p className={`up text-paper/70 leading-snug ${hero ? "text-sm pb-2" : "hidden md:block text-xs pb-1"}`} style={{ ["--d" as string]: 300 }}>
            {hero ? (
              <>
                {date}
                <br />
              </>
            ) : null}
            {tagline}
          </p>
          <nav className={`up flex items-center gap-5 text-sm ${hero ? "pb-2" : "pb-1"}`} style={{ ["--d" as string]: 360 }}>
            {links && <span className="hidden md:contents">{links}</span>}
            {children}
          </nav>
        </div>
        {links && (
          <nav aria-label="Sections" className="md:hidden flex gap-5 overflow-x-auto px-6 pb-3 text-sm">
            {links}
          </nav>
        )}
      </div>
      <div className="draw h-2 bg-vermilion" style={{ ["--d" as string]: 200 }} />
    </header>
  );
}
