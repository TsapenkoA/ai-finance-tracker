import { Icon } from "../ui/Icon";

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
  pending?: boolean;
}

export function ErrorState({ message, onRetry, pending }: ErrorStateProps) {
  return (
    <div className="error-state">
      <Icon name="alert" />
      <p role="alert">{message}</p>
      <button
        type="button"
        className="button button-secondary"
        disabled={pending}
        onClick={onRetry}
      >
        {pending && <Icon name="loader" className="spinner" />}
        {pending ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
