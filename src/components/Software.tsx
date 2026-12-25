import type { ReactNode } from "react";

/** Programs worth having, each with what one person thinks of it. */
export function Software({ children }: { children: ReactNode }) {
  return <ul className="software">{children}</ul>;
}

export function Tool({
  name,
  href,
  icon,
  children,
}: {
  name: string;
  href: string;
  /** A file in `public/software-icons`. */
  icon: string;
  children: ReactNode;
}) {
  return (
    <li>
      <span>
        <img src={`/software-icons/${icon}`} alt="" loading="lazy" />
      </span>
      <div>
        <a href={href} target="_blank" rel="noopener noreferrer">
          {name}
        </a>
        {children}
      </div>
    </li>
  );
}
