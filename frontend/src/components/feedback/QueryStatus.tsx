import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine);
}

export function QueryStatus({
  updating,
  previous,
}: {
  updating?: boolean;
  previous?: boolean;
}) {
  const online = useOnline();
  if (online && !updating) return null;
  return (
    <p className="query-status" role="status">
      {!online
        ? "You’re offline. Results will refresh when the connection returns."
        : previous
          ? "Updating results… Previous results are shown until the new selection loads."
          : "Refreshing results…"}
    </p>
  );
}
