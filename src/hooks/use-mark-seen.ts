import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { markItemsSeen } from "@/lib/frames.functions";

/**
 * Marks a kind of item as seen once the member has looked at the list, so the
 * banner and red dots go away. The "New" labels stay until the page reloads.
 */
export function useMarkSeen(kind: "titles" | "frames", hasNew: boolean) {
  const queryClient = useQueryClient();
  const done = useRef(false);
  useEffect(() => {
    if (!hasNew || done.current) return;
    done.current = true;
    void markItemsSeen({ data: { kind } })
      .then(() => queryClient.invalidateQueries({ queryKey: ["my-new-items"] }))
      .catch(() => {
        done.current = false;
      });
  }, [hasNew, kind, queryClient]);
}
