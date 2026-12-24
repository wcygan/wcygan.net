import type { ReactNode } from "react";
import { Picture } from "./Picture";
import type { Scene } from "./scene";
import type { View } from "./tokens";

/** Links to other sites open in a new tab, as they do in article text. */
const outside = (href: string) =>
  href.startsWith("http")
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};

/** The post in one sentence, right below its title. */
export function Idea({ children }: { children: ReactNode }) {
  return <p className="pieces-idea">{children}</p>;
}

export interface Moment {
  /** One or two sentences. Say what changes. */
  says: ReactNode;
  /** What the picture shows, for readers who cannot see it. */
  label: string;
}
/**
 * One picture for each thing that changes. The reader scrolls through them, so
 * there is nothing to press, and every picture stays on the page to look back
 * at. Each one starts from the picture before it.
 */
export function Moments({
  scenes,
  steps,
  view,
}: {
  scenes: readonly Scene[];
  steps: readonly Moment[];
  view?: View;
}) {
  return (
    <ol className="pieces-moments">
      {steps.map((step, i) => (
        <li key={i}>
          <p>{step.says}</p>
          <Picture
            scene={scenes.slice(Math.max(0, i - 1), i + 1)}
            room={scenes}
            view={view}
            label={step.label}
          />
        </li>
      ))}
    </ol>
  );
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

/** Something real: a photo, or a picture the post is about, such as a map. */
export function Photo({
  src,
  alt,
  width,
  height,
  caption,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption?: ReactNode;
}) {
  return (
    <figure className="pieces-photo" data-graphic-frame="bare">
      <img {...{ src, alt, width, height }} loading="lazy" />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Things with an icon of their own, such as apps. */
export function Shelf({
  items,
}: {
  items: readonly { name: string; icon: ReactNode; href: string }[];
}) {
  return (
    <ul className="pieces-shelf">
      {items.map((item) => (
        <li key={item.name}>
          <a href={item.href} {...outside(item.href)}>
            <span aria-hidden="true">{item.icon}</span>
            {item.name}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The sections of a long post, beside the column on a wide page. */
export function Contents({
  items,
  current,
}: {
  items: readonly { id: string; title: ReactNode }[];
  /** The section the reader has reached. */
  current?: string;
}) {
  return (
    <nav className="pieces-contents" aria-label="Contents">
      <ol>
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={item.id === current ? "location" : undefined}
            >
              {item.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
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
