import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Database, Send, Sparkles } from "lucide-react";
import { z } from "zod";
import { calendar, dashboard } from "@/api/resources";
import { Button } from "@/components/ui/primitives/button";
import { Textarea } from "@/components/ui/primitives/textarea";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/primitives/sheet";
import { PeriodPicker } from "@/components/finance/period-picker";
import { SpendingChart } from "@/components/finance/spending-chart";
import { Status } from "@/components/feedback/status";
import { useUrlState } from "@/hooks/use-url-state";
import { useMobile } from "@/hooks/use-mobile";
import { readStored, writeStored } from "@/lib/storage";
import { money, monthLabel } from "@/lib/format";
import { periodSchema } from "@/features/dashboard/schemas";
import { useChat } from "./hooks/chat-context";
import { AnswerCard } from "./components/answer-card";

const suggestions = [
  "Where did most of my money go this month?",
  "How does this month compare to last month?",
  "How much did I spend on Food?",
  "Can you summarise my spending this month?",
];
export function AssistantPage() {
  const chat = useChat();
  const mobile = useMobile();
  const [state, set] = useUrlState(periodSchema);
  const clock = useQuery({
    queryKey: ["calendar"],
    queryFn: ({ signal }) => calendar(signal),
    staleTime: 60_000,
  });
  const month = state.month || clock.data?.today.slice(0, 7) || "";
  const [input, setInput] = useState(() => readStored("question", z.string().max(500)) ?? "");
  const [sheet, setSheet] = useState<"context" | "suggestions" | null>(null);
  const [selected, setSelected] = useState<string>();
  const history = useRef<HTMLDivElement>(null);
  const context = useQuery({
    queryKey: ["dashboard", month],
    queryFn: ({ signal }) => dashboard(month, signal),
    enabled: !!month,
    placeholderData: keepPreviousData,
  });
  const snapshot = chat.turns
    .find((turn) => turn.id === selected)
    ?.response?.data_used.tools.findLast((tool) => tool.result)?.result;
  const facts = snapshot || context.data;
  const contextPeriod = snapshot?.period || context.data?.month || month;
  useEffect(() => writeStored("question", input), [input]);
  useLayoutEffect(() => {
    const element = history.current;
    if (element) element.scrollTop = chat.scroll.current;
    return () => {
      if (element) chat.scroll.current = element.scrollTop;
    };
  }, [chat.scroll]);
  function submit(question = input) {
    if (!question.trim() || !month || chat.busy) return;
    setInput("");
    setSheet(null);
    void chat.send(question.trim(), month);
    requestAnimationFrame(() => {
      history.current?.scrollTo({ top: history.current.scrollHeight, behavior: "smooth" });
    });
  }
  const contextView = (
    <>
      <section className="panel">
        <h2>Context</h2>
        <p className="muted">
          {snapshot
            ? "Data used for the selected answer."
            : "Recorded data for the selected period."}
        </p>
        <dl className="context-values">
          <div>
            <dt>Period</dt>
            <dd>{contextPeriod ? monthLabel(contextPeriod) : "Loading…"}</dd>
          </div>
          <div>
            <dt>Total income</dt>
            <dd className="positive">{money(facts?.total_income ?? "0")}</dd>
          </div>
          <div>
            <dt>Total expenses</dt>
            <dd className="negative">{money(facts?.total_expenses ?? "0")}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd>{money(facts?.balance ?? "0")}</dd>
          </div>
        </dl>
        <Status
          error={context.error}
          busy={context.isFetching && !!context.data}
          onRetry={() => {
            void context.refetch();
          }}
        />
      </section>
      <section className="panel">
        <h2>Spending by category</h2>
        {facts && <SpendingChart categories={facts.categories} total={facts.total_expenses} />}
      </section>
    </>
  );
  return (
    <div className="page assistant-page">
      <header className="page-heading">
        <div>
          <h1>Assistant</h1>
          <p>Ask questions about your income, expenses and spending habits.</p>
        </div>
        <PeriodPicker
          label="Period for new questions"
          value={month}
          month={clock.data?.today.slice(0, 7) || month}
          onChange={(value) => {
            setSelected(undefined);
            set({ month: value });
          }}
        />
      </header>
      <div className="assistant-mobile-tools">
        <Button variant="outline" onClick={() => setSheet("context")}>
          <Database />
          Context
        </Button>
        <Button variant="outline" onClick={() => setSheet("suggestions")}>
          <Sparkles />
          Suggestions
        </Button>
      </div>
      <div className="assistant-layout">
        <section className="chat-panel">
          <div
            className="chat-history"
            ref={history}
            role="log"
            aria-label="Conversation"
            aria-live="polite"
            onScroll={(event) => {
              chat.scroll.current = event.currentTarget.scrollTop;
            }}
          >
            {chat.turns.length === 0 && (
              <div className="chat-welcome">
                <Sparkles />
                <h2>Ask about your recorded finances</h2>
                <p>Choose a period and ask a question below.</p>
              </div>
            )}
            {chat.turns.map((turn) => (
              <div className="chat-turn" key={turn.id}>
                <div className="user-message">
                  <p>{turn.question}</p>
                  <small>{monthLabel(turn.period)}</small>
                </div>
                {turn.pending ? (
                  <p role="status" className="muted">
                    Analysing your recorded transactions…
                  </p>
                ) : turn.error ? (
                  <div className="chat-error">
                    <span>{turn.error}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void chat.send(turn.question, turn.period, turn.id);
                      }}
                      disabled={chat.busy}
                    >
                      Try again
                    </Button>
                  </div>
                ) : (
                  <AnswerCard
                    turn={turn}
                    onContext={() => {
                      setSelected(turn.id);
                      setSheet("context");
                    }}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="composer">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <Textarea
                aria-label="Ask a question"
                placeholder="Ask a question…"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={500}
                rows={1}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    submit();
                  }
                }}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send question"
                disabled={!input.trim() || chat.busy || !month}
              >
                <Send />
              </Button>
            </form>
            <div className="desktop-suggestions">
              {suggestions.map((question) => (
                <Button
                  variant="outline"
                  key={question}
                  onClick={() => submit(question)}
                  disabled={chat.busy}
                >
                  {question}
                </Button>
              ))}
            </div>
            <p className="privacy-note">
              Questions and relevant financial summaries are sent to Google Gemini.
            </p>
          </div>
        </section>
        {!mobile && <aside className="assistant-sidebar">{contextView}</aside>}
      </div>
      <Sheet
        open={sheet !== null}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
      >
        <SheetContent side="bottom" className="mobile-sheet">
          <SheetTitle>
            {sheet === "context" ? "Financial context" : "Suggested questions"}
          </SheetTitle>
          <SheetDescription>
            {sheet === "context"
              ? "Facts from the selected period or answer snapshot."
              : "Ask about your recorded transactions."}
          </SheetDescription>
          {sheet === "context" ? (
            contextView
          ) : (
            <div className="suggestions-list">
              {suggestions.map((question) => (
                <Button
                  key={question}
                  variant="outline"
                  onClick={() => submit(question)}
                  disabled={chat.busy}
                >
                  {question}
                </Button>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
