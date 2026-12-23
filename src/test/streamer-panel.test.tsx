import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { myPlanQuery, type MyPlan } from "@/lib/account.functions";
import { Route } from "@/routes/_authenticated/streamer";

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({
    profile: { id: "1", username: "lyra", display_name: "Lyra", bio: "", role: "streamer" },
    role: "streamer",
  }),
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: () => null,
}));
vi.mock("@/components/community/GoLiveButton", () => ({ GoLiveButton: () => null }));

function panel(period: MyPlan["period"]) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(myPlanQuery().queryKey, {
    features: period ? ["profile_stats"] : [],
    period,
  });
  const Panel = Route.options.component as ComponentType;
  return renderToString(
    <QueryClientProvider client={queryClient}>
      <Panel />
    </QueryClientProvider>,
  );
}

describe("Streamer panel", () => {
  beforeEach(() => {
    vi.spyOn(Route, "useSearch").mockReturnValue({ tab: "subscription" } as never);
    vi.spyOn(Route, "useNavigate").mockReturnValue(vi.fn() as never);
  });

  it("opens for a streamer whose plan was given for good", () => {
    const html = panel({ term: 12, startsAt: "2026-12-01", endsAt: null, source: "manual" });
    expect(html).toContain("for good");
    expect(html).toContain("It has no end date");
  });

  it("shows when a plan ends", () => {
    const html = panel({
      term: 1,
      startsAt: "2026-12-01",
      endsAt: "2027-01-20T12:00:00Z",
      source: "manual",
    });
    expect(html).toContain("until Jan 20, 2027");
  });

  it("opens on the free plan", () => {
    expect(panel(null)).toContain("Free plan");
  });
});
