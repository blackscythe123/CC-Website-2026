import { cardPreviewModel, type CardPreviewInput } from "@/lib/cardPreview";

/** A small copy of the blog card readers will see in the list, so authors check cover, title and summary together. */
export default function PostCardPreview(props: CardPreviewInput) {
  const card = cardPreviewModel(props);
  return (
    <figure aria-label="How your post looks on the blog list" className="overflow-hidden rounded-xl border border-border bg-bg shadow-card">
      {card.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.cover} alt={card.coverAlt} className="h-36 w-full object-cover" />
      ) : (
        <div className="flex h-24 items-center justify-center bg-surface text-xs text-muted">No cover image. The site shows a picture for the vertical.</div>
      )}
      <div className="space-y-1.5 p-3.5">
        <span className="inline-block rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-accent">{card.category}</span>
        <h4 className={`text-base font-bold leading-snug ${card.untitled ? "italic text-muted" : ""}`}>{card.title}</h4>
        {card.excerpt ? <p className="line-clamp-3 text-sm text-muted">{card.excerpt}</p> : <p className="text-sm italic text-subtle">No summary yet.</p>}
        <p className="text-xs text-muted">{card.meta}</p>
        {card.tags.length ? (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {card.tags.map((t) => (
              <span key={t} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold">
                #{t}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </figure>
  );
}
