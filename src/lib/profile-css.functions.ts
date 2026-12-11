import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail } from "@/lib/community-db";
import { customCssMaxLength } from "@/lib/profile-css";

export const getMyCustomCss = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("custom_css")
      .eq("id", context.userId)
      .single();
    fail(error);
    return data?.custom_css ?? "";
  });

export const myCustomCssQuery = () =>
  queryOptions({ queryKey: ["my-custom-css"], queryFn: () => getMyCustomCss() });

export const saveMyCustomCss = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ css: z.string().max(customCssMaxLength) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ custom_css: data.css.trim() })
      .eq("id", context.userId);
    fail(error);
    return { ok: true };
  });
