import { Fragment, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { PageIntro } from "@/components/community/PageIntro";
import { termsLastUpdated } from "@/lib/legal";
import { breadcrumbs, seo } from "@/lib/seo";
import { termsDocuments, type TermsBlock, type TermsLanguage } from "@/lib/terms";

export const Route = createFileRoute("/terms")({
  validateSearch: z.object({ lang: z.enum(["en", "pl"]).optional().catch(undefined) }),
  head: () =>
    seo(
      "Terms of Service",
      "The rules for using The Crystal Tavern: accounts, community rules, your content, moderation and appeals, cosmetics and Streamer Plans. Also available in Polish.",
      {
        path: "/terms",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Terms of Service", path: "/terms" },
        ]),
      },
    ),
  component: TermsPage,
});

const linkClass = "font-semibold text-primary underline-offset-4 hover:underline";

/** Renders **bold**, *italic* and [text](href) inside one paragraph. */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(text.slice(last, index));
    const key = parts.length;
    if (match[1] !== undefined) parts.push(<strong key={key}>{match[1]}</strong>);
    else if (match[2] !== undefined) parts.push(<em key={key}>{match[2]}</em>);
    else if (match[4]?.startsWith("/"))
      parts.push(
        <a key={key} href={match[4]} className={linkClass}>
          {match[3]}
        </a>,
      );
    else
      parts.push(
        <a
          key={key}
          href={match[4]}
          className={linkClass}
          rel="noopener noreferrer"
          target="_blank"
        >
          {match[3]}
        </a>,
      );
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function Block({ block }: { block: TermsBlock }) {
  if (typeof block === "string") return <p>{inline(block)}</p>;
  return (
    <ul className="list-disc space-y-2 pl-6 marker:text-primary">
      {block.list.map((item, index) => (
        <li key={index}>{inline(item)}</li>
      ))}
    </ul>
  );
}

function TermsPage() {
  const { lang } = Route.useSearch();
  const language: TermsLanguage = lang ?? "en";
  const doc = termsDocuments[language];
  const pl = language === "pl";
  return (
    <div lang={language}>
      <PageIntro
        eyebrow={pl ? "Zasady Tawerny" : "The Tavern's rules"}
        title={doc.title}
        description={`${doc.intro} ${doc.updated}: ${termsLastUpdated[language]}.`}
        action={
          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-lg border p-1 text-sm"
          >
            {(["en", "pl"] as const).map((option) => (
              <Link
                key={option}
                to="/terms"
                search={option === "en" ? {} : { lang: option }}
                aria-current={option === language ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${option === language ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-primary"}`}
              >
                {option === "en" ? "English" : "Polski"}
              </Link>
            ))}
          </div>
        }
      />
      <div className="section-shell max-w-3xl pb-16">
        <nav
          aria-label={pl ? "Na tej stronie" : "On this page"}
          className="mt-10 rounded-lg border p-5 text-sm"
        >
          <p className="eyebrow">{pl ? "Na tej stronie" : "On this page"}</p>
          <ol className="mt-3 grid gap-1.5 text-muted-foreground sm:grid-cols-2">
            {doc.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="hover:text-primary">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        {doc.sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="scroll-mt-28 border-b py-10 last:border-b-0"
          >
            <h2 className="font-editorial text-2xl font-bold">{section.title}</h2>
            <div className="mt-4 space-y-4 text-base leading-7 text-foreground/85">
              {section.blocks.map((block, index) => (
                <Fragment key={index}>
                  <Block block={block} />
                </Fragment>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
