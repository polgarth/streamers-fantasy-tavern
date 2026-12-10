import type { ReactNode } from "react";

export function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b bg-card/30">
      <div className="pointer-events-none absolute -right-20 -top-40 size-96 rounded-full bg-accent/10 blur-3xl" />
      <div className="section-shell relative flex flex-col justify-between gap-7 py-14 sm:py-20 md:flex-row md:items-end">
        <div className="max-w-3xl">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="display-title mt-4 text-4xl sm:text-5xl lg:text-6xl">{title}</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
    </section>
  );
}
