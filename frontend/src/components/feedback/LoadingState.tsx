import { Icon } from "../ui/Icon";

export function LoadingState({ message = "Loading…" }: { message?: string }) {
  return (
    <p role="status" className="loading-state">
      <Icon name="loader" className="spinner" />
      {message}
    </p>
  );
}
