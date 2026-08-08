import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { bindReaderInput } from "../reader/input.js";
import { createReaderLoop } from "../reader/loop.js";
import type { ReaderChunk, ReaderFrameDriver, ReaderLoop } from "../reader/loop.js";
import { createDomReaderRenderer } from "../reader/renderer.js";
import { createEngineWorker } from "../workers/createEngineWorker.js";
import { requestPreparedChunks } from "../workers/requestPreparedChunks.js";
import { createDefaultProfile } from "../profile/defaultProfile.js";
import { detectLang } from "./detectLang.js";
import { applyTheme, resolveInitialTheme, toggleTheme } from "./theme.js";
import type { Theme } from "./theme.js";

interface Session {
  textId: string;
  lang: "ja" | "en";
  chunks: readonly ReaderChunk[];
}

const THEME_STORAGE_KEY = "crest:theme";

/** React はホーム画面の状態とマウント/破棄のみを持つ。読書ループの中身には触らない。 */
export function App(): JSX.Element {
  const interactionRoot = useRef<HTMLElement>(null);
  const readerRoot = useRef<HTMLDivElement>(null);
  const workerRef = useRef<Worker | null>(null);

  const [theme, setTheme] = useState<Theme>("dark");
  const [text, setText] = useState("");
  const [langChoice, setLangChoice] = useState<"auto" | "ja" | "en">("auto");
  const [session, setSession] = useState<Session | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // テーマとワーカーはアプリの寿命だけ生きる。セッション(読書中かどうか)とは独立。
  useEffect(() => {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    const prefersLight = matchMedia("(prefers-color-scheme: light)").matches;
    const initial = resolveInitialTheme(prefersLight, stored);
    setTheme(initial);
    applyTheme(document.documentElement, initial);

    workerRef.current = createEngineWorker();
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  // 読書ループの生成と破棄。DOM 操作は renderer.ts の中だけで行われる。
  useEffect(() => {
    if (session === null) return;
    const surface = readerRoot.current;
    const inputTarget = interactionRoot.current;
    if (surface === null || inputTarget === null) return;

    const renderer = createDomReaderRenderer(surface);
    const frameDriver: ReaderFrameDriver = {
      request: (callback) => requestAnimationFrame(callback),
      cancel: (handle) => cancelAnimationFrame(handle),
    };
    const loop: ReaderLoop = createReaderLoop({
      textId: session.textId,
      lang: session.lang,
      chunks: session.chunks,
      startSpeed: 1,
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    }, renderer, frameDriver);
    const input = bindReaderInput(inputTarget, loop, {
      now: () => performance.now(),
      setTimer: (callback, delayMs) => setTimeout(callback, delayMs),
      clearTimer: (handle) => clearTimeout(handle as number),
      vibrate: (durationMs) => {
        if (typeof navigator.vibrate === "function") navigator.vibrate(durationMs);
      },
    });

    surface.focus();
    loop.start(performance.now());

    return () => {
      input.destroy();
      loop.destroy();
    };
  }, [session]);

  const handleToggleTheme = (): void => {
    const next = toggleTheme(theme);
    setTheme(next);
    applyTheme(document.documentElement, next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
  };

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      setError("文章を貼り付けてから読んでください。");
      return;
    }
    const worker = workerRef.current;
    if (worker === null) return;

    setError(null);
    setIsPreparing(true);
    const lang = langChoice === "auto" ? detectLang(trimmed) : langChoice;
    requestPreparedChunks(worker, { text: trimmed, lang, profile: createDefaultProfile(lang) })
      .then((chunks) => {
        if (chunks.length === 0) {
          setError("この文章からは読める単位を見つけられませんでした。");
          return;
        }
        setSession({ textId: `session-${Date.now()}`, lang, chunks });
      })
      .catch(() => {
        setError("読み込みに失敗しました。もう一度試してください。");
      })
      .finally(() => setIsPreparing(false));
  };

  const handleBackToHome = (): void => {
    setSession(null);
  };

  if (session !== null) {
    return (
      <main ref={interactionRoot} className="reader-shell">
        <div className="reader-heading" aria-hidden="true">CREST</div>
        <div
          ref={readerRoot}
          className="reader-viewport"
          tabIndex={0}
          role="region"
          aria-label="適応型リーダー"
        />
        <div className="reader-footer">
          <p className="reader-instruction">押すとブレーキ · 長押しで文脈を開く</p>
          <button
            type="button"
            className="reader-back"
            onClick={handleBackToHome}
            onPointerDown={(event) => event.stopPropagation()}
          >
            戻る
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="home-shell">
      <button
        type="button"
        className="theme-toggle"
        onClick={handleToggleTheme}
        aria-label={theme === "dark" ? "ライトモードに切り替え" : "ダークモードに切り替え"}
      >
        {theme === "dark" ? "light" : "dark"}
      </button>
      <div className="home-heading" aria-hidden="true">CREST</div>
      <form className="home-form" onSubmit={handleSubmit}>
        <textarea
          className="home-textarea"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="ここに文章を貼り付ける"
          aria-label="読む文章"
        />
        <div className="home-lang" role="group" aria-label="言語">
          {(["auto", "ja", "en"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="home-lang-option"
              aria-pressed={langChoice === value}
              onClick={() => setLangChoice(value)}
            >
              {value === "auto" ? "自動" : value === "ja" ? "日本語" : "English"}
            </button>
          ))}
        </div>
        <button type="submit" className="home-submit" disabled={isPreparing}>
          {isPreparing ? "準備中…" : "読む"}
        </button>
        {error !== null ? <p className="home-error" role="alert">{error}</p> : null}
      </form>
    </main>
  );
}
