/** A section's big title, rising in once when the page opens. */
export default function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pt-8 pb-4 mb-6 border-b-[3px] border-ink">
      <h1 className="font-display opsz font-extrabold text-[clamp(48px,7vw,96px)] leading-[0.88] tracking-[-0.045em]">
        <span className="ln"><span style={{ ["--d" as string]: 100 }}>{title}</span></span>
      </h1>
      {children && <div className="up text-sm text-mute pb-1" style={{ ["--d" as string]: 350 }}>{children}</div>}
    </div>
  );
}
