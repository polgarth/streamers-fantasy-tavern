import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * A member's name that opens their profile. Falls back to plain text when there
 * is no username (deleted member, editorial posts).
 */
export function MemberName({
  username,
  children,
  className,
  deleted = false,
}: {
  username?: string | null | undefined;
  children: ReactNode;
  className?: string | undefined;
  deleted?: boolean | undefined;
}) {
  if (!username || deleted) return <span className={className}>{children}</span>;
  return (
    <Link
      to="/members/$username"
      params={{ username }}
      className={cn("transition hover:text-primary hover:underline underline-offset-2", className)}
    >
      {children}
    </Link>
  );
}
