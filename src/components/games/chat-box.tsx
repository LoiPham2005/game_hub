"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CHAT_MAX_LENGTH, type ChatMessage } from "@/games/protocol";

const REACTIONS = ["👏", "😂", "😱", "😭", "🔥"];

export function ChatBox({
  messages,
  youId,
  onSend,
}: {
  messages: ChatMessage[];
  youId: string;
  onSend: (text: string) => void;
}) {
  const t = useTranslations("games.chat");
  const [text, setText] = useState("");
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <section>
      <h2 className="mb-2 font-bold">{t("title")}</h2>
      <ul ref={listRef} className="h-40 overflow-y-auto text-[0.95rem]" aria-live="polite">
        {messages.length === 0 && <li className="text-muted">{t("empty")}</li>}
        {messages.map((message) => (
          <li key={message.id} className="py-0.5 break-words">
            <span className={`font-semibold ${message.playerId === youId ? "text-brand" : ""}`}>
              {message.name}:
            </span>{" "}
            {message.text}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-1">
        {REACTIONS.map((reaction) => (
          <Button
            key={reaction}
            size="icon"
            variant="ghost"
            className="text-xl"
            aria-label={reaction}
            onClick={() => onSend(reaction)}
          >
            {reaction}
          </Button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-2 flex gap-2">
        <Input
          id="chat-text"
          value={text}
          maxLength={CHAT_MAX_LENGTH}
          autoComplete="off"
          className="text-base"
          aria-label={t("placeholder")}
          placeholder={t("placeholder")}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="outline">
          {t("send")}
        </Button>
      </form>
    </section>
  );
}
