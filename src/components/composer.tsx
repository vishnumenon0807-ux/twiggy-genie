"use client";

import { useState, type FormEvent } from "react";
import { stopReading, useMic, type VoiceLanguage } from "@/components/voice";

const LANGUAGES: { value: VoiceLanguage; label: string }[] = [
  { value: "en-IN", label: "English" },
  { value: "hi-IN", label: "हिन्दी" },
];

type Props = {
  busy: boolean;
  onSend: (text: string, spoken: boolean) => void;
  readReplies: boolean;
  onReadReplies: (on: boolean) => void;
};

// The message box: type, or tap the mic and talk
export function Composer({ busy, onSend, readReplies, onReadReplies }: Props) {
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const mic = useMic(language, (heard) => onSend(heard, true));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || mic.listening || !text.trim()) return;
    stopReading();
    onSend(text, false);
    setText("");
  }

  return (
    <form onSubmit={submit} className="border-t border-line py-4">
      <div className="mx-auto max-w-2xl px-5">
        <div className="flex gap-2">
          <label htmlFor="message" className="sr-only">
            Message Genie
          </label>
          <input
            id="message"
            value={mic.listening ? mic.words : text}
            onChange={(e) => setText(e.target.value)}
            readOnly={mic.listening}
            autoComplete="off"
            placeholder={mic.listening ? "Listening" : "Ask Genie"}
            className="min-w-0 flex-1 rounded-xl border border-line bg-milk px-4 py-3 placeholder:text-muted"
          />
          {mic.supported && (
            <button
              type="button"
              onClick={mic.listening ? mic.stop : mic.start}
              disabled={busy && !mic.listening}
              aria-label={mic.listening ? "Stop listening" : "Speak your message"}
              className={`flex w-12 shrink-0 items-center justify-center rounded-xl disabled:opacity-50 ${
                mic.listening ? "bg-tomato text-milk ring-4 ring-tomato/25 motion-safe:animate-pulse" : "bg-mustard hover:bg-mustard-pale"
              }`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>
          )}
          <button
            disabled={busy || mic.listening || !text.trim()}
            className="shrink-0 rounded-xl bg-linear-to-r from-tomato to-tomato-deep px-5 font-semibold text-milk hover:from-tomato-deep disabled:opacity-50"
          >
            Send
          </button>
        </div>

        {mic.supported && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
            <fieldset className="flex items-center gap-3" disabled={mic.listening}>
              <legend className="sr-only">Language you speak</legend>
              {LANGUAGES.map((l) => (
                <label key={l.value} className="flex cursor-pointer items-center gap-1.5">
                  <input type="radio" name="voice-language" checked={language === l.value} onChange={() => setLanguage(l.value)} className="accent-tomato" />
                  {l.label}
                </label>
              ))}
            </fieldset>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={readReplies}
                onChange={(e) => {
                  onReadReplies(e.target.checked);
                  if (!e.target.checked) stopReading();
                }}
                className="accent-tomato"
              />
              Read replies aloud when I speak
            </label>
          </div>
        )}
        <p role="alert" className="text-sm font-medium text-tomato-deep">
          {mic.error}
        </p>
      </div>
    </form>
  );
}