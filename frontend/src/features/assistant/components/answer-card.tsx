import { Copy, Database, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/primitives/button";
import { SpendingChart } from "@/components/finance/spending-chart";
import { ComparisonChart } from "@/components/finance/comparison-chart";
import { monthLabel } from "@/lib/format";
import type { Turn } from "../schemas";

export function AnswerCard({ turn, onContext }: { turn: Turn; onContext: () => void }) {
  const response = turn.response;
  if (!response) return null;
  const result = response.data_used.tools.findLast((tool) => tool.result)?.result;
  const parts = response.answer.split(/(\$[\d,]+\.\d{2}|[+-]?\d+\.\d%)/g);
  return (
    <div className="assistant-answer">
      <span className="assistant-avatar">
        <Sparkles size={18} />
      </span>
      <article className="answer-card">
        <p className="answer-text">
          {parts.map((part, index) =>
            /^\$|^[+-]?\d+\.\d%/.test(part) ? <strong key={index}>{part}</strong> : part,
          )}
        </p>
        {result?.comparison ? (
          <ComparisonChart comparison={result.comparison} />
        ) : result?.categories.length ? (
          <SpendingChart categories={result.categories} total={result.total_expenses} />
        ) : null}
        <details className="data-used">
          <summary>
            <Database size={16} />
            Data used · {result?.total_transactions ?? 0} transactions
          </summary>
          <p className="muted">
            Snapshot: {new Date(response.data_used.captured_at).toLocaleString("en-US")}.{" "}
            {monthLabel(response.period)}.
          </p>
          {response.data_used.tools.map((tool, index) => (
            <div key={index}>
              <strong>{tool.name}</strong>
              <pre>
                {JSON.stringify(
                  { arguments: tool.arguments, result: tool.result, error: tool.error },
                  null,
                  2,
                )}
              </pre>
            </div>
          ))}
        </details>
        <div className="answer-actions">
          <Button variant="outline" size="sm" onClick={onContext}>
            View context
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy answer"
            onClick={() => {
              void navigator.clipboard?.writeText(response.answer);
            }}
          >
            <Copy />
          </Button>
        </div>
      </article>
    </div>
  );
}
