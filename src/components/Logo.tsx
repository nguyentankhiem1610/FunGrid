export function Logo({ size = 'text-2xl' }: { size?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display ${size}`}>
      <span aria-hidden className="grid size-[1.15em] grid-cols-2 gap-[0.08em]">
        <span className="rounded-[25%] bg-chili" />
        <span className="rounded-[25%] bg-mai" />
        <span className="rounded-[25%] bg-jade" />
        <span className="rounded-full bg-cream" />
      </span>
      FunGrid
    </span>
  )
}
