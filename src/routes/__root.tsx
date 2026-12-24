import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider } from "@/components/auth-provider";
import { RestrictionGate } from "@/components/RestrictionGate";
import { PresenceProvider } from "@/components/presence-provider";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { CookieBanner } from "@/components/layout/CookieBanner";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Snowfall } from "@/components/layout/Snowfall";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="section-shell flex min-h-[65vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow">Lost between realms</p>
      <h1 className="display-title mt-5 text-7xl text-primary">404</h1>
      <p className="mt-4 max-w-md text-muted-foreground">
        This path has faded from the map. Return to the tavern and begin another adventure.
      </p>
      <Link
        to="/"
        className="mt-8 rounded-md bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
      >
        Return home
      </Link>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="section-shell flex min-h-[65vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow">A spell went wrong</p>
      <h1 className="display-title mt-4 text-4xl">This page didn't load</h1>
      <p className="mt-4 text-muted-foreground">Try the spell again, or return to safer ground.</p>
      <div className="mt-7 flex gap-3">
        <button
          onClick={() => {
            void router.invalidate();
            reset();
          }}
          className="rounded-md bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
        >
          Try again
        </button>
        <a href="/" className="rounded-md border px-5 py-3 text-sm">
          Go home
        </a>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "The Crystal Tavern — Where Fantasy Legends Gather" },
      {
        name: "description",
        content:
          "Stories, streams and fellowship for Final Fantasy, Zelda and fantasy gaming adventurers.",
      },
      { name: "author", content: "The Crystal Tavern" },
      { name: "theme-color", content: "#101a2c" },
      // Needed on iPhone and iPad, where notifications work only from the home-screen app.
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Crystal Tavern" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PresenceProvider>
          <RestrictionGate>
            <div className="min-h-screen">
              <SiteHeader />
              <main>
                <Outlet />
              </main>
              <SiteFooter />
            </div>
          </RestrictionGate>
          <Snowfall />
          <CookieBanner />
          <Toaster position="bottom-right" />
        </PresenceProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
