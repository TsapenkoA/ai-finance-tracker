import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { askAssistant } from "../../api/ai";
import type { AssistantResponse } from "../../api/ai";
import { getDashboard } from "../../api/analytics";
import { errorMessage } from "../../api/client";
import { ErrorState } from "../../components/feedback/ErrorState";
import { LoadingState } from "../../components/feedback/LoadingState";
import { Icon } from "../../components/ui/Icon";
import { MonthPicker } from "../../components/ui/MonthPicker";
import { today } from "../../lib/dates";
import { monthLabel } from "../../lib/months";
import { AssistantContext, AssistantVisual, DataUsed } from "./AssistantFacts";

interface Turn {
  id: number;
  question: string;
  period: string;
  response?: AssistantResponse;
  error?: string;
}

const suggestions = [
  "Where did most of my money go this month?",
  "How does this month compare to last month?",
  "How much did I spend on Food?",
  "Can you summarise my spending this month?",
];

const sessionKey = "fintrack-assistant-session";
function restoreTurns(): Turn[] {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(sessionKey) ?? "[]",
    );
    if (!Array.isArray(saved)) return [];
    return saved
      .filter(
        (turn): turn is Turn =>
          turn &&
          typeof turn.id === "number" &&
          typeof turn.question === "string" &&
          typeof turn.period === "string",
      )
      .map((turn) =>
        turn.response || turn.error
          ? turn
          : { ...turn, error: "Request interrupted. Please try again." },
      );
  } catch {
    return [];
  }
}

export function AssistantPage() {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>(restoreTurns);
  const [pending, setPending] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [copyNotice, setCopyNotice] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const sending = useRef(false);
  const nextId = useRef(Math.max(0, ...turns.map((turn) => turn.id)));
  const history = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(turns));
    } catch {}
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [turns]);
  const selectedAnswer = turns.find((turn) => turn.id === selected)?.response;
  const dashboard = useQuery({
    queryKey: ["dashboard", month],
    queryFn: ({ signal }) => getDashboard(month, signal),
    enabled: !selectedAnswer,
  });
  const context =
    selectedAnswer?.data_used.dashboard ??
    (!selectedAnswer ? dashboard.data : undefined);

  async function send(text: string, retry?: Turn) {
    if (!text.trim() || sending.current) return;
    const turn = retry ?? {
      id: ++nextId.current,
      question: text.trim(),
      period: month,
    };
    sending.current = true;
    setPending(turn.id);
    setTurns((current) =>
      retry
        ? current.map((item) =>
            item.id === turn.id
              ? { ...turn, error: undefined, response: undefined }
              : item,
          )
        : [...current, turn],
    );
    if (!retry) setQuestion("");
    try {
      const response = await askAssistant(turn.question, turn.period);
      setTurns((current) =>
        current.map((item) =>
          item.id === turn.id ? { ...item, response } : item,
        ),
      );
      setSelected(turn.id);
    } catch (error) {
      setTurns((current) =>
        current.map((item) =>
          item.id === turn.id ? { ...item, error: errorMessage(error) } : item,
        ),
      );
    } finally {
      sending.current = false;
      setPending(null);
    }
  }

  async function copy(turn: Turn) {
    try {
      await navigator.clipboard.writeText(turn.response!.answer);
      setCopyNotice({ id: turn.id, text: "Answer copied." });
    } catch {
      setCopyNotice({
        id: turn.id,
        text: "Could not copy. Select the answer text to copy it.",
      });
    }
  }

  return (
    <section className="assistant-page">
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
        <MonthPicker
          label="Period for new questions"
          value={month}
          onChange={(value) => {
            setMonth(value);
            setSelected(null);
          }}
        />
      </div>
      <div className="assistant-layout">
        <div className="assistant-chat">
          <div
            ref={history}
            className="assistant-history"
            role="log"
            aria-label="Finance conversation"
            aria-live="polite"
            aria-relevant="additions text"
          >
            {!turns.length && (
              <div className="assistant-welcome">
                <Icon name="assistant" size={32} />
                <h2>Understand your spending</h2>
                <p>
                  Choose a question below or ask about your recorded
                  transactions.
                </p>
              </div>
            )}
            {turns.map((turn) => (
              <div className="assistant-turn" key={turn.id}>
                <div className="assistant-question">
                  <p>{turn.question}</p>
                  <span>
                    {monthLabel(turn.response?.period ?? turn.period)}
                  </span>
                </div>
                <article
                  className="assistant-reply"
                  aria-label="Assistant answer"
                >
                  <span className="assistant-avatar">
                    <Icon name="assistant" />
                  </span>
                  <div className="assistant-reply-body">
                    {pending === turn.id && (
                      <p role="status" className="assistant-sending">
                        <Icon name="loader" className="spinner" />
                        Analysing recorded transactions…
                      </p>
                    )}
                    {turn.error && <p role="alert">{turn.error}</p>}
                    {turn.response && (
                      <>
                        <p className="assistant-answer">
                          {turn.response.answer}
                        </p>
                        <AssistantVisual response={turn.response} />
                        <DataUsed response={turn.response} />
                      </>
                    )}
                    {(turn.error ||
                      turn.response?.status === "ai_unavailable") && (
                      <button
                        className="button button-secondary"
                        type="button"
                        disabled={pending !== null}
                        onClick={() => void send(turn.question, turn)}
                      >
                        Try again
                      </button>
                    )}
                    {turn.response &&
                      turn.response.status !== "ai_unavailable" && (
                        <div className="assistant-answer-actions">
                          <button
                            type="button"
                            className="assistant-context-button"
                            aria-pressed={selected === turn.id}
                            onClick={() => setSelected(turn.id)}
                          >
                            View context
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Copy answer"
                            onClick={() => void copy(turn)}
                          >
                            <Icon name="copy" />
                          </button>
                          {copyNotice?.id === turn.id && (
                            <span role="status">{copyNotice.text}</span>
                          )}
                        </div>
                      )}
                  </div>
                </article>
              </div>
            ))}
          </div>
          <form
            className="assistant-composer"
            aria-label="Ask Finance Assistant"
            onSubmit={(event) => {
              event.preventDefault();
              void send(question);
            }}
          >
            <label htmlFor="assistant-question" className="sr-only">
              Your question
            </label>
            <textarea
              id="assistant-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question…"
              maxLength={500}
              rows={1}
              required
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  void send(question);
                }
              }}
            />
            <button
              type="submit"
              className="button button-primary"
              aria-label="Send question"
              disabled={!question.trim() || pending !== null}
            >
              <Icon
                name={pending !== null ? "loader" : "send"}
                className={pending !== null ? "spinner" : undefined}
              />
            </button>
          </form>
          <div
            className="assistant-suggestions"
            aria-label="Suggested questions"
          >
            {suggestions.map((text, index) => (
              <button
                key={text}
                type="button"
                disabled={pending !== null}
                onClick={() => void send(text)}
              >
                <Icon
                  name={
                    index === 0
                      ? "assistant"
                      : index === 1
                        ? "chart"
                        : index === 2
                          ? "coffee"
                          : "description"
                  }
                />
                {text}
              </button>
            ))}
          </div>
        </div>
        <aside className="assistant-sidebar" aria-label="Financial context">
          {context ? (
            <AssistantContext data={context} snapshot={!!selectedAnswer} />
          ) : selectedAnswer ? (
            <section className="assistant-context-card">
              <h2>Context</h2>
              <p>No transaction data was used for this answer.</p>
            </section>
          ) : dashboard.isError ? (
            <ErrorState
              message={errorMessage(dashboard.error)}
              pending={dashboard.isFetching}
              onRetry={() => void dashboard.refetch()}
            />
          ) : (
            <LoadingState message="Loading financial context…" />
          )}
        </aside>
      </div>
    </section>
  );
}
