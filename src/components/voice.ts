"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// Speech in and out, using only what the browser has built in (Web Speech
// API). No audio goes through our server; Chrome sends it to Google.

export type VoiceLanguage = "en-IN" | "hi-IN";

// TypeScript does not ship these types yet, so here are the parts we use
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
  stop(): void;
};
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser's address bar, then try again.",
  "audio-capture": "No microphone found.",
  "no-speech": "I didn't hear anything. Tap the mic and try again.",
  network: "Speech needs an internet connection. Please type instead.",
};

// The mic. onHeard gets the full sentence once the user stops talking.
export function useMic(language: VoiceLanguage, onHeard: (text: string) => void) {
  // False on the server and in browsers without speech recognition (Firefox)
  const supported = useSyncExternalStore(
    () => () => {},
    () => !!recognitionClass(),
    () => false
  );
  const [listening, setListening] = useState(false);
  const [words, setWords] = useState(""); // what was heard so far
  const [error, setError] = useState("");
  const current = useRef<Recognition | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  function start() {
    const Recognition = recognitionClass();
    if (!Recognition || current.current) return;
    stopReading(); // or the mic would hear Genie

    const mic = new Recognition();
    let heard = "";
    let failed = false;
    mic.lang = language;
    mic.interimResults = true;
    mic.onresult = (e) => {
      heard = Array.from(e.results, (r) => r[0].transcript).join(" ").trim();
      setWords(heard);
    };
    mic.onerror = (e) => {
      failed = true;
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? "I could not hear that. Please try again.");
    };
    mic.onend = () => {
      current.current = null;
      setListening(false);
      setWords("");
      if (heard && !failed) onHeard(heard);
    };

    current.current = mic;
    setError("");
    setListening(true);
    mic.start();
  }

  return { supported, listening, words, error, start, stop: () => current.current?.stop() };
}

// Read a reply aloud. Sentence by sentence, because Chrome goes silent in
// the middle of long texts.
export function readAloud(markdown: string) {
  if (!("speechSynthesis" in window)) return;
  stopReading();
  const language = /\p{Script=Devanagari}/u.test(markdown) ? "hi-IN" : "en-IN";
  const text = markdown
    .replace(/[*_#`]/g, "")
    .replace(/₹\s?([\d,]+)/g, language === "hi-IN" ? "$1 रुपये" : "$1 rupees")
    .replace(/^\s*[-•]\s*/gm, "");

  for (const sentence of text.split(/(?<=[.!?।])\s+|\n+/)) {
    if (!sentence.trim()) continue;
    const line = new SpeechSynthesisUtterance(sentence.trim());
    line.lang = language;
    window.speechSynthesis.speak(line);
  }
}

export function stopReading() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}