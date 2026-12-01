import { EmptyState } from "../../components/feedback/EmptyState";
import { Icon } from "../../components/ui/Icon";

export function AssistantPage() {
  return (
    <section>
      <div className="page-heading">
        <div className="page-title-with-icon">
          <span className="page-icon">
            <Icon name="assistant" />
          </span>
          <div>
            <h1>Finance Assistant</h1>
            <p className="page-description">
              Ask questions about your income, expenses and spending habits.
            </p>
          </div>
        </div>
      </div>
      <EmptyState
        icon="assistant"
        title="Understand your spending"
        description="Questions about your transactions and monthly comparisons are coming soon. Your recorded transactions will provide the context for each answer."
      />
    </section>
  );
}
