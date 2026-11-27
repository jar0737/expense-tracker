/** A page whose content follows in a later step; the navigation already leads here. */
export function PagePlaceholder({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-3 px-5 py-8 sm:px-8 md:py-10">
      <h1 className="text-[clamp(1.75rem,2vw+1rem,2.5rem)]">{title}</h1>
      <p className="max-w-[60ch] text-text-2">{intro}</p>
    </div>
  );
}
