import { useEffect, useState } from "react";
import { Button } from "@/components/ui/primitives/button";
import { message } from "@/api/http";

export function Status({
  error,
  busy,
  onRetry,
}: {
  error?: unknown;
  busy?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="status-slot" aria-live="polite" role="status">
      {error ? (
        <>
          <span>{message(error)}</span>
          {onRetry && (
            <Button variant="ghost" size="sm" onClick={onRetry}>
              Try again
            </Button>
          )}
        </>
      ) : busy ? (
        "Updating… Previous results are shown."
      ) : (
        ""
      )}
    </div>
  );
}
export function OfflineNotice() {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const refresh = () => setOffline(!navigator.onLine);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);
  return (
    <div role="status" aria-live="polite" className={offline ? "offline-notice" : "sr-only"}>
      {offline ? "You’re offline. Previously loaded data may be out of date." : ""}
    </div>
  );
}
