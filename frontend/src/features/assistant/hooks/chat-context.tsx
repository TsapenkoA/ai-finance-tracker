import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ask } from "@/api/resources";
import { message } from "@/api/http";
import { readStored, writeStored } from "@/lib/storage";
import { requestKey } from "@/lib/format";
import { answerSchema, chatSchema, type Turn } from "../schemas";

type Chat = {
  turns: Turn[];
  send: (question: string, period: string, retry?: string) => Promise<void>;
  busy: boolean;
  scroll: React.RefObject<number>;
};
const Context = createContext<Chat | null>(null);
export function ChatProvider({ children }: { children: ReactNode }) {
  const [turns, setTurns] = useState<Turn[]>(() =>
    (readStored("chat", chatSchema) ?? []).map((turn) =>
      turn.pending
        ? { ...turn, pending: false, error: "The request was interrupted. Try again." }
        : turn,
    ),
  );
  const inFlight = useRef(false);
  const scroll = useRef(0);
  useEffect(() => writeStored("chat", turns.slice(-20)), [turns]);
  async function send(question: string, period: string, retry?: string) {
    if (inFlight.current || !question.trim()) return;
    inFlight.current = true;
    const id = retry || requestKey();
    const turn: Turn = { id, question, period, created: new Date().toISOString(), pending: true };
    setTurns((items) =>
      retry
        ? items.map((item) =>
            item.id === id ? { ...item, error: undefined, pending: true } : item,
          )
        : [...items.slice(-19), turn],
    );
    try {
      const response = answerSchema.parse(await ask(question, period));
      setTurns((items) =>
        items.map((item) =>
          item.id === id
            ? {
                ...item,
                response,
                error: ["ai_unavailable", "ai_invalid_response"].includes(response.status)
                  ? response.answer
                  : undefined,
                pending: false,
              }
            : item,
        ),
      );
    } catch (error) {
      setTurns((items) =>
        items.map((item) =>
          item.id === id ? { ...item, error: message(error), pending: false } : item,
        ),
      );
    } finally {
      inFlight.current = false;
    }
  }
  return (
    <Context.Provider value={{ turns, send, busy: turns.some((turn) => turn.pending), scroll }}>
      {children}
    </Context.Provider>
  );
}
export function useChat() {
  const context = useContext(Context);
  if (!context) throw new Error("Chat context is missing.");
  return context;
}
