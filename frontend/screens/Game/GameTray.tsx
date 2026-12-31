import React from "react";

import { useCutout } from "@/components/popup/useCutout";
import { cn } from "@/lib/utils";
import type { BookCloth } from "@/components/book/bookCloth";

/** The open box of the chosen game: its rim in cloth, the insert, and what lies in it. */
export const GameTray: React.FC<{ cloth: BookCloth; className?: string; children: React.ReactNode }> = ({ cloth, className, children }) => (
  <section className="game-tray" data-cloth={cloth}>
    <div className={cn("game-insert", className)}>{children}</div>
  </section>
);

/** A figure of thick cardboard in its wooden foot. */
export const Standee: React.FC<{ name: string; img: string; place: number }> = ({ name, img, place }) => {
  const cut = useCutout(img, { size: 360 });
  // It stands up once it is punched out, not before.
  if (cut === undefined) return <span />;
  return (
    <span className="game-standee" style={{ "--at": place } as React.CSSProperties}>
      <img src={cut?.url ?? img} alt={name} draggable={false} data-plain={cut ? undefined : ""} />
      <i aria-hidden />
    </span>
  );
};
