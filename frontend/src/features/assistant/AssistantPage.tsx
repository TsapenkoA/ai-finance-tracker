import { PageHeader } from "../../components/layout/PageHeader";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { askAssistant } from "../../api/ai";
import type { AssistantResponse } from "../../api/ai";
import { getDashboard } from "../../api/analytics";
import { errorMessage } from "../../api/client";
import { ErrorState } from "../../components/feedback/ErrorState";
import { LoadingState } from "../../components/feedback/LoadingState";
import { Icon } from "../../components/ui/Icon";
import { Dialog } from "../../components/ui/Dialog";
import { MonthPicker } from "../../components/ui/MonthPicker";
import { today } from "../../lib/dates";
import { monthLabel } from "../../lib/months";
import { AssistantContext, AssistantVisual, DataUsed } from "./AssistantFacts";
import { useSessionState } from "../../lib/useSessionState";
import { QueryStatus, useOnline } from "../../components/feedback/QueryStatus";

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

export function AssistantPage({ active = true }: { active?: boolean }) {
  const [month, setMonth] = useSessionState(
    "fintrack-assistant-period",
    today().slice(0, 7),
  );
  const [allTime, setAllTime] = useSessionState(
    "fintrack-assistant-all",
    false,
  );
  const online = useOnline();
  const [mobile, setMobile] = useState(
    () => window.matchMedia("(max-width: 767px)").matches,
  );
  const [sheet, setSheet] = useState<"context" | "suggestions" | null>(null);
  const contextButton = useRef<HTMLButtonElement>(null);
  const suggestionsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => {
      setMobile(media.matches);
      setSheet(null);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!active) setSheet(null);
  }, [active]);
  const [contextOpen, setContextOpen] = useState(
    () => !window.matchMedia("(max-width: 800px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 800px)");
    const update = () => setContextOpen(!media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [suggestionsOpen, setSuggestionsOpen] = useState(
    () => !window.matchMedia("(max-width: 767px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setSuggestionsOpen(!media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [question, setQuestion] = useSessionState(
    "fintrack-assistant-question",
    "",
  );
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
  const followLatest = useRef(true);
  const historyPosition = useRef(0);
  useEffect(() => {
    if (!mobile || !active) return;
    const input = document.getElementById(
      "assistant-question",
    ) as HTMLTextAreaElement | null;
    if (!input) return;
    if (!question) input.style.removeProperty("height");
    else {
      input.style.height = "36px";
      input.style.height = `${Math.min(input.scrollHeight, 96)}px`;
    }
  }, [mobile, question, active]);
  useEffect(() => {
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(turns));
    } catch {}
  }, [turns]);
  useLayoutEffect(() => {
    if (!active || !history.current) return;
    history.current.scrollTop = followLatest.current
      ? history.current.scrollHeight
      : historyPosition.current;
  }, [turns, active]);
  const selectedAnswer = turns.find((turn) => turn.id === selected)?.response;
  const dashboard = useQuery({
    queryKey: ["dashboard", allTime ? "all" : month],
    queryFn: ({ signal }) => getDashboard(allTime ? "all" : month, signal),
    enabled: active && !selectedAnswer,
    placeholderData: keepPreviousData,
  });
  const context =
    selectedAnswer?.data_used.dashboard ??
    (!selectedAnswer ? dashboard.data : undefined);

  async function send(text: string, retry?: Turn) {
    if (!text.trim() || sending.current || !online) return;
    followLatest.current = true;
    const turn = retry ?? {
      id: ++nextId.current,
      question: text.trim(),
      period: allTime ? "all" : month,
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

  const suggestionButtons = (
    <div className="assistant-suggestions" aria-label="Suggested questions">
      {suggestions.map((text, index) => (
        <button
          key={text}
          type="button"
          disabled={pending !== null || !online}
          onClick={() => {
            if (mobile) setSheet(null);
            void send(text);
          }}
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
  );
  const contextContent = (
    <aside className="assistant-sidebar" aria-label="Financial context">
      <QueryStatus
        updating={!selectedAnswer && dashboard.isFetching}
        previous={dashboard.isPlaceholderData}
      />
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
  );

  if (!active) return null;

  return (
    <section className="assistant-page">
      <PageHeader
        title="Assistant"
        description="Ask questions about your income, expenses and spending habits."
        icon="assistant"
      >
        <div className="dashboard-periods">
          <MonthPicker
            label="Period for new questions"
            value={month}
            disabled={allTime}
            onChange={(value) => {
              setMonth(value);
              setSelected(null);
            }}
          />
          <button
            type="button"
            className="button button-secondary all-time-button"
            aria-pressed={allTime}
            onClick={() => {
              setAllTime(!allTime);
              setSelected(null);
            }}
          >
            <Icon name="calendarRange" />
            All time
          </button>
        </div>
      </PageHeader>
      {mobile && (
        <div className="assistant-mobile-actions">
          <button
            ref={contextButton}
            type="button"
            className="button button-secondary"
            aria-label="Financial context"
            aria-haspopup="dialog"
            aria-expanded={sheet === "context"}
            onClick={() => setSheet("context")}
          >
            <Icon name="database" />
            Context
          </button>
          <button
            ref={suggestionsButton}
            type="button"
            className="button button-secondary"
            aria-label="Suggested questions"
            aria-haspopup="dialog"
            aria-expanded={sheet === "suggestions"}
            onClick={() => setSheet("suggestions")}
          >
            <Icon name="assistant" />
            Suggestions
          </button>
        </div>
      )}
      <div className="assistant-layout">
        <div className="assistant-chat">
          <div
            ref={history}
            className="assistant-history"
            onScroll={(event) => {
              const element = event.currentTarget;
              historyPosition.current = element.scrollTop;
              followLatest.current =
                element.scrollHeight -
                  element.scrollTop -
                  element.clientHeight <
                48;
            }}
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
                  {mobile
                    ? "Ask about your recorded transactions or open Suggestions."
                    : "Choose a question below or ask about your recorded transactions."}
                </p>
              </div>
            )}
            {turns.map((turn) => (
              <div className="assistant-turn" key={turn.id}>
                <div className="assistant-question">
                  <p dir="auto">{turn.question}</p>
                  <span>
                    {monthLabel(turn.response?.period ?? turn.period)}
                  </span>
                </div>
                <article
                  className="assistant-reply"
                  data-status={turn.error ? "error" : turn.response?.status}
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
                        <p className="assistant-answer" dir="auto">
                          {turn.response.answer
                            .split(
                              /([+\-\u2212]?\$[\d,]+(?:\.\d{2})?|\b\d+(?:[.,]\d+)?%|\b\d{4}-\d{2}\b)/g,
                            )
                            .map((part, index) =>
                              index % 2 ? (
                                <bdi dir="ltr" key={index}>
                                  {mobile ? <strong>{part}</strong> : part}
                                </bdi>
                              ) : (
                                part
                              ),
                            )}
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
                            onClick={() => {
                              setSelected(turn.id);
                              if (mobile) setSheet("context");
                            }}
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
              onChange={(event) => {
                setQuestion(event.target.value);
                if (mobile) {
                  event.target.style.height = "36px";
                  event.target.style.height = `${Math.min(event.target.scrollHeight, 96)}px`;
                }
              }}
              placeholder="Ask a question…"
              maxLength={500}
              aria-describedby="assistant-data-notice"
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
              disabled={!question.trim() || pending !== null || !online}
            >
              <Icon
                name={pending !== null ? "loader" : "send"}
                className={pending !== null ? "spinner" : undefined}
              />
            </button>
          </form>
          <QueryStatus />
          <p id="assistant-data-notice" className="field-hint">
            Questions and relevant financial summaries are sent to Google
            Gemini.
          </p>
          {!mobile && (
            <details
              className="assistant-suggestions-details"
              open={suggestionsOpen}
              onToggle={(event) => setSuggestionsOpen(event.currentTarget.open)}
            >
              <summary>Suggested questions</summary>
              {suggestionButtons}
            </details>
          )}
        </div>
        {!mobile && (
          <details
            className="assistant-context-details"
            open={contextOpen}
            onToggle={(event) => setContextOpen(event.currentTarget.open)}
          >
            <summary>Financial context</summary>
            {contextContent}
          </details>
        )}
      </div>
      {mobile && sheet && (
        <Dialog
          title={
            sheet === "context" ? "Financial context" : "Suggested questions"
          }
          className="filter-sheet assistant-sheet"
          canClose
          onClose={() => setSheet(null)}
          fallbackFocus={
            sheet === "context" ? contextButton : suggestionsButton
          }
        >
          {sheet === "context" ? contextContent : suggestionButtons}
        </Dialog>
      )}
    </section>
  );
}
