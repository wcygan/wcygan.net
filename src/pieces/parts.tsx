import type { ReactNode } from "react";

/** Links to other sites open in a new tab, as they do in article text. */
const outside = (href: string) =>
  href.startsWith("http")
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};

/** The post in one sentence, right below its title. */
export function Idea({ children }: { children: ReactNode }) {
  return <p className="pieces-idea">{children}</p>;
}

/** Up to four numbers that set the scale. Not a place for ratings or praise. */
export function Facts({
  items,
}: {
  items: readonly { value: ReactNode; of: ReactNode }[];
}) {
  return (
    <dl className="pieces-facts">
      {items.map((item, i) => (
        <div key={i}>
          <dt>{item.of}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Something true that the reader can skip. Use at most one in a post. */
export function Note({ children }: { children: ReactNode }) {
  return <aside className="pieces-note">{children}</aside>;
}

/** Where to read more: a book chapter, a paper, or the documentation. */
export function Sources({
  items,
}: {
  items: readonly {
    title: ReactNode;
    href: string;
    /** Who made it: an author, a book or a site. */
    from: ReactNode;
    /** The cover of a book. */
    cover?: string;
  }[];
}) {
  return (
    <section className="pieces-sources" aria-label="Read more">
      <h2>Read more</h2>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            {item.cover && <img src={item.cover} alt="" loading="lazy" />}
            <a href={item.href} {...outside(item.href)}>
              {item.title}
            </a>
            <span>{item.from}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
