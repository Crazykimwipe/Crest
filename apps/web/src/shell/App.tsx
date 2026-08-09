import { useEffect, useRef, useState } from "react";
import type { FocusEvent, FormEvent } from "react";
import { updateProfile } from "@crest/engine";
import type { Chunk, ReadEvent, TerrainPoint, UserProfile } from "@crest/engine";
import { bindReaderInput } from "../reader/input.js";
import { createReaderLoop } from "../reader/loop.js";
import type { ReaderChunk, ReaderFrameDriver, ReaderLoop, ReaderRenderer } from "../reader/loop.js";
import { createDomReaderRenderer } from "../reader/renderer.js";
import { createTerrainStripRenderer } from "../reader/terrain.js";
import { bindReaderChromeActivity, createReaderChromeController } from "../reader/readerChrome.js";
import type { ReaderChromeController } from "../reader/readerChrome.js";
import { createEngineWorker } from "../workers/createEngineWorker.js";
import { requestPreparedChunks } from "../workers/requestPreparedChunks.js";
import { countAutomatized, loadProfile, saveProfile } from "../profile/storage.js";
import { baseSpeedAfterSession, baseSpeedToCruiseMultiplier } from "../profile/cruise.js";
import {
  loadPreviousSession,
  savePreviousSession,
} from "../profile/sessionMetrics.js";
import type { SessionMetrics } from "../profile/sessionMetrics.js";
import { loadFrequency, saveFrequency } from "../frequency/storage.js";
import type { FrequencyExport } from "../frequency/table.js";
import { detectLang } from "./detectLang.js";
import { scheduleCompletionTransition } from "./completionTransition.js";
import { applyTheme, THEME_STORAGE_KEY } from "./theme.js";
import type { Theme } from "./theme.js";
import { ResultScreen } from "./ResultScreen.js";
import { describeSpeedChange, hasNewReaderEvent } from "./readerFeedback.js";
import { summarizeReaderProgress } from "./readerProgress.js";
import { sampleTextFor } from "./sampleText.js";
import { isCompletedSession, summarizeSession } from "./sessionSummary.js";
import { ThemeSwitcher } from "./ThemeSwitcher.js";
import { bindVisualViewport } from "./visualViewport.js";
import { readClipboardTextIfCurrent } from "./clipboard.js";
import { LandingStory } from "./LandingStory.js";

interface Session {
  textId: string;
  lang: "ja" | "en";
  readerChunks: readonly ReaderChunk[];
  chunks: readonly Chunk[];
  terrain: readonly TerrainPoint[];
}

interface Result {
  terrain: readonly TerrainPoint[];
  events: readonly ReadEvent[];
  automatizedCount: number;
  previousMetrics: SessionMetrics | null;
  completed: boolean;
}

export interface AppProps {
  initialTheme?: Theme;
}

/** React はホーム/結果の状態とマウント・破棄のみを持つ。読書ループの中身には触らない。 */
export function App({ initialTheme = "blue" }: AppProps): JSX.Element {
  const interactionRoot = useRef<HTMLElement>(null);
  const readerRoot = useRef<HTMLDivElement>(null);
  const terrainRoot = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const homeTitleRef = useRef<HTMLHeadingElement>(null);
  const readerProgressRef = useRef<HTMLDivElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const frequencyRef = useRef<FrequencyExport | undefined>(undefined);
  const readerChromeControllerRef = useRef<ReaderChromeController | null>(null);
  const restoreHomeFocusRef = useRef(false);
  const homeActionPointerRef = useRef(false);
  const clipboardRequestRef = useRef(0);

  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [text, setText] = useState("");
  const [langChoice, setLangChoice] = useState<"auto" | "ja" | "en">("auto");
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readerChromeVisible, setReaderChromeVisible] = useState(true);
  const [readerAnnouncement, setReaderAnnouncement] = useState("");
  const [readerFeedback, setReaderFeedback] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isReadingClipboard, setIsReadingClipboard] = useState(false);
  const [clipboardMessage, setClipboardMessage] = useState<string | null>(null);

  useEffect(() => {
    frequencyRef.current = loadFrequency(localStorage);
    workerRef.current = createEngineWorker();
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (session !== null || result !== null || !restoreHomeFocusRef.current) return;
    restoreHomeFocusRef.current = false;
    homeTitleRef.current?.focus();
  }, [result, session]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined) return;
    const binding = bindVisualViewport(document.documentElement, viewport);
    return () => binding.destroy();
  }, []);

  // 読書ループの生成と破棄。DOM 操作は renderer.ts の中だけで行われる。
  useEffect(() => {
    if (session === null) return;
    const surface = readerRoot.current;
    const terrainSurface = terrainRoot.current;
    const inputTarget = interactionRoot.current;
    if (surface === null || terrainSurface === null || inputTarget === null) return;

    let learned = false;
    let completionTimer: number | null = null;
    let feedbackTimer: number | null = null;
    let progressTimer: number | null = null;
    /**
     * 学習ループを閉じる唯一の場所。読み切っても中断しても一度だけ走る。
     * ここで updateProfile を呼ばないと、アプリは何も覚えないまま終わる。
     */
    const learn = (events: readonly ReadEvent[]): void => {
      if (learned) return;
      learned = true;
      const current = profileRef.current;
      if (current === null) return;

      const summary = summarizeSession(events);
      const completed = isCompletedSession(events);
      const previousMetrics = loadPreviousSession(localStorage, session.lang);
      const learnedProfile = updateProfile(current, events, session.chunks, session.terrain);
      const next = {
        ...learnedProfile,
        baseSpeed: baseSpeedAfterSession(learnedProfile.baseSpeed, summary.finalSpeed, completed),
      };
      profileRef.current = next;
      saveProfile(localStorage, session.lang, next);
      if (frequencyRef.current !== undefined) {
        saveFrequency(localStorage, frequencyRef.current);
      }
      if (completed) {
        savePreviousSession(localStorage, session.lang, {
          finalSpeed: summary.finalSpeed,
          chunksPerMinute: summary.chunksPerMinute,
        });
      }
      setResult({
        terrain: session.terrain,
        events: [...events],
        automatizedCount: countAutomatized(next),
        previousMetrics,
        completed,
      });
    };

    const textRenderer = createDomReaderRenderer(surface);
    const terrainRenderer = createTerrainStripRenderer(terrainSurface);
    const renderer: ReaderRenderer = {
      initialize(chunks, lang, reducedMotion): void {
        textRenderer.initialize(chunks, lang, reducedMotion);
        terrainRenderer.initialize(session.terrain, chunks, reducedMotion);
      },
      render(index, progress, state, speed): void {
        textRenderer.render(index, progress, state, speed);
        terrainRenderer.render(index, progress, speed, state);
      },
      destroy(): void {
        textRenderer.destroy();
        terrainRenderer.destroy();
      },
    };
    const frameDriver: ReaderFrameDriver = {
      request: (callback) => requestAnimationFrame(callback),
      cancel: (handle) => cancelAnimationFrame(handle),
    };
    const loop: ReaderLoop = createReaderLoop({
      textId: session.textId,
      lang: session.lang,
      chunks: session.readerChunks,
      startSpeed: baseSpeedToCruiseMultiplier(profileRef.current?.baseSpeed ?? 0),
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      onFinish: (events) => {
        learn(events);
        completionTimer = scheduleCompletionTransition(
          events,
          (callback, delayMs) => window.setTimeout(callback, delayMs),
          () => setSession(null),
        );
      },
    }, renderer, frameDriver);
    const updateAccessibleProgress = (): void => {
      const target = readerProgressRef.current;
      if (target === null) return;
      const progress = summarizeReaderProgress(
        session.readerChunks,
        loop.index,
        loop.speed,
        loop.state === "finished",
      );
      if (target.getAttribute("aria-valuetext") === progress.valueText) return;
      target.setAttribute("aria-valuenow", String(progress.percent));
      target.setAttribute("aria-valuetext", progress.valueText);
      target.textContent = progress.valueText;
    };
    const showFeedback = (message: string, hideAfterMs: number | null = 3_200): void => {
      if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
      setReaderAnnouncement(message);
      setReaderFeedback(message);
      if (hideAfterMs !== null) {
        feedbackTimer = window.setTimeout(() => {
          feedbackTimer = null;
          setReaderFeedback("");
        }, hideAfterMs);
      }
    };
    const input = bindReaderInput(inputTarget, {
      brake(now): void {
        const before = loop.speed;
        const previousLastEvent = loop.events[loop.events.length - 1];
        loop.brake(now);
        if (!hasNewReaderEvent(previousLastEvent, loop.events)) return;
        showFeedback(describeSpeedChange("slower", before, loop.speed));
      },
      hold(now): void {
        const before = loop.state;
        loop.hold(now);
        if (before === loop.state || loop.state !== "held") return;
        showFeedback("停止中です。離すと、この節の先頭から再開します。", null);
      },
      resume(now): void {
        const before = loop.state;
        loop.resume(now);
        if (before !== "held" || loop.state === "held") return;
        showFeedback(`節の先頭から再開しました　いまの速さ ${loop.speed.toFixed(2)}×`);
      },
      accelerate(now): void {
        const before = loop.speed;
        const previousLastEvent = loop.events[loop.events.length - 1];
        loop.accelerate(now);
        if (!hasNewReaderEvent(previousLastEvent, loop.events)) return;
        showFeedback(describeSpeedChange("faster", before, loop.speed));
      },
      swipeAccelerate(now): void {
        const before = loop.speed;
        const previousLastEvent = loop.events[loop.events.length - 1];
        loop.swipeAccelerate(now);
        if (!hasNewReaderEvent(previousLastEvent, loop.events)) return;
        showFeedback(describeSpeedChange("faster", before, loop.speed));
      },
    }, {
      now: () => performance.now(),
      setTimer: (callback, delayMs) => setTimeout(callback, delayMs),
      clearTimer: (handle) => clearTimeout(handle as number),
      vibrate: (durationMs) => {
        if (typeof navigator.vibrate === "function") navigator.vibrate(durationMs);
      },
    });
    const chrome = createReaderChromeController({
      setVisible: setReaderChromeVisible,
      schedule: (callback, delayMs) => window.setTimeout(callback, delayMs),
      cancel: (handle) => window.clearTimeout(handle as number),
      canHide: () => {
        const focusedChrome = document.activeElement?.closest(".reader-chrome");
        return focusedChrome === null || focusedChrome === undefined;
      },
    });
    readerChromeControllerRef.current = chrome;
    const chromeActivity = bindReaderChromeActivity(inputTarget, chrome);

    surface.focus();
    chrome.start();
    loop.start(performance.now());
    updateAccessibleProgress();
    progressTimer = window.setInterval(updateAccessibleProgress, 1_000);
    setReaderFeedback("");
    setReaderAnnouncement(`読書を開始しました。現在の速さ ${loop.speed.toFixed(2)}倍`);

    return () => {
      // 中断(戻る)でも学習を取りこぼさない。onFinish 済みなら learned で弾かれる。
      if (completionTimer !== null) window.clearTimeout(completionTimer);
      if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
      if (progressTimer !== null) window.clearInterval(progressTimer);
      learn(loop.events);
      chromeActivity.destroy();
      chrome.destroy();
      if (readerChromeControllerRef.current === chrome) readerChromeControllerRef.current = null;
      input.destroy();
      loop.destroy();
    };
  }, [session]);

  const handleThemeChange = (next: Theme): void => {
    setTheme(next);
    applyTheme(document.documentElement, next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
  };

  const startReading = (sourceText: string, requestedLang: "auto" | "ja" | "en"): void => {
    clipboardRequestRef.current += 1;
    setIsReadingClipboard(false);
    const trimmed = sourceText.trim();
    if (trimmed.length === 0) {
      setError("文章を貼り付けてから読んでください。");
      return;
    }
    const worker = workerRef.current;
    if (worker === null) return;

    setIsEditing(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setError(null);
    setResult(null);
    setIsPreparing(true);
    const lang = requestedLang === "auto" ? detectLang(trimmed) : requestedLang;
    const profile = loadProfile(localStorage, lang);
    profileRef.current = profile;

    requestPreparedChunks(worker, {
      text: trimmed,
      lang,
      profile,
      ...(frequencyRef.current === undefined ? {} : { frequency: frequencyRef.current }),
    })
      .then((prepared) => {
        frequencyRef.current = prepared.frequency;
        if (prepared.readerChunks.length === 0) {
          setError("この文章からは読める単位を見つけられませんでした。");
          return;
        }
        setReaderChromeVisible(true);
        setSession({
          textId: `session-${Date.now()}`,
          lang,
          readerChunks: prepared.readerChunks,
          chunks: prepared.chunks,
          terrain: prepared.terrain,
        });
      })
      .catch((cause: unknown) => {
        // 実際の原因を画面に出す。握り潰すと dev で何も追えない。
        const detail = cause instanceof Error ? cause.message : String(cause);
        setError(`読み込みに失敗しました: ${detail}`);
        console.error("[crest] prepare failed", cause);
      })
      .finally(() => setIsPreparing(false));
  };

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    startReading(text, langChoice);
  };

  const handleSample = (): void => {
    const sample = sampleTextFor(langChoice);
    setText(sample.text);
    startReading(sample.text, sample.lang);
  };

  const handleClipboard = (): void => {
    setError(null);
    const requestId = clipboardRequestRef.current + 1;
    clipboardRequestRef.current = requestId;
    setIsReadingClipboard(true);
    setClipboardMessage("クリップボードを確認しています…");
    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    void readClipboardTextIfCurrent(
      clipboard,
      requestId,
      () => clipboardRequestRef.current,
    ).then((result) => {
      if (result === null) return;
      setIsReadingClipboard(false);
      if (result.status === "success") {
        setText(result.text);
        setClipboardMessage(
          `クリップボードから${result.text.trim().length.toLocaleString("ja-JP")}文字を読み込みました。`,
        );
        return;
      }
      if (result.status === "empty") {
        setClipboardMessage("クリップボードに文章が見つかりませんでした。");
        return;
      }
      setClipboardMessage("読み込めませんでした。入力欄を長押しして貼り付けてください。");
    });
  };

  const handleTextBlur = (event: FocusEvent<HTMLTextAreaElement>): void => {
    if (homeActionPointerRef.current) return;
    const next = event.relatedTarget;
    if (next instanceof HTMLElement && next.closest(".home-actions") !== null) return;
    setIsEditing(false);
  };

  const closeKeyboard = (): void => {
    textareaRef.current?.blur();
    setIsEditing(false);
  };

  if (session !== null) {
    return (
      <main ref={interactionRoot} className="reader-shell">
        <header className="reader-heading">
          <span aria-hidden="true">CREST</span>
          <button
            type="button"
            className="reader-help"
            aria-expanded={readerChromeVisible}
            aria-controls="reader-guide"
            onClick={() => readerChromeControllerRef.current?.start()}
          >
            使い方
          </button>
        </header>
        <div
          ref={readerRoot}
          className="reader-viewport"
          tabIndex={0}
          role="region"
          aria-label="適応型リーダー"
          aria-describedby="reader-description reader-progress"
        />
        <p id="reader-description" className="visually-hidden">
          文章は意味のまとまりごとに自動で進みます。速すぎたら画面を押してください。
        </p>
        <p
          className={`reader-feedback${readerChromeVisible ? " reader-feedback--guide-visible" : ""}${readerFeedback === "" ? " reader-feedback--hidden" : ""}`}
          aria-hidden="true"
        >
          {readerFeedback === "" ? "操作を反映しました" : readerFeedback}
        </p>
        <div
          id="reader-guide"
          className={`reader-footer reader-chrome reader-chrome--bottom${readerChromeVisible ? "" : " reader-chrome--hidden"}`}
          aria-hidden={!readerChromeVisible}
        >
          <p className="reader-guide-title">中央の言葉を追ってください</p>
          <div className="reader-instruction" aria-label="読書中の操作">
            <span><strong>押す</strong><small>少しゆっくり</small></span>
            <span><strong>長押し</strong><small>止めて前後を見る</small></span>
            <span><strong>上へ払う</strong><small>少し速く</small></span>
          </div>
          <p className="reader-guide-note">下の山が高いほど、そのまとまりを少し長く表示します。</p>
          <button
            type="button"
            className="reader-back"
            tabIndex={readerChromeVisible ? 0 : -1}
            onClick={() => setSession(null)}
          >
            読書を終える
          </button>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {readerAnnouncement}
        </p>
        <div
          ref={readerProgressRef}
          id="reader-progress"
          className="visually-hidden"
          role="progressbar"
          aria-label="読書の進み具合"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          aria-valuetext="読書の進み具合を計算しています"
        >
          読書の進み具合を計算しています
        </div>
        <div
          ref={terrainRoot}
          className="reader-terrain-strip"
          aria-hidden="true"
        />
      </main>
    );
  }

  if (result !== null) {
    return (
      <ResultScreen
        terrain={result.terrain}
        events={result.events}
        automatizedCount={result.automatizedCount}
        previousMetrics={result.previousMetrics}
        completed={result.completed}
        theme={theme}
        onThemeChange={handleThemeChange}
        onReplay={() => startReading(text, langChoice)}
        onBack={() => {
          restoreHomeFocusRef.current = true;
          setResult(null);
        }}
      />
    );
  }

  const characterCount = text.trim().length;

  return (
    <div className={`home-shell${isEditing ? " home-shell--editing" : ""}`}>
      <header className="home-header">
        <a className="home-brand" href="#top" aria-label="Crest トップへ">CREST</a>
        <nav className="home-nav" aria-label="ページ内ナビゲーション">
          <a href="#controls">操作</a>
          <a href="#terrain">地形</a>
          <a href="#principle">考え方</a>
        </nav>
        <a className="home-header-cta" href="#try-crest">試してみる</a>
        <ThemeSwitcher theme={theme} onChange={handleThemeChange} />
      </header>

      <main className="home-main">
        <section id="top" className="home-hero" aria-labelledby="home-title">
          <div className="home-layout">
            <div className="home-intro">
              <p className="home-eyebrow">ADAPTIVE CHUNK READER</p>
              <h1 ref={homeTitleRef} id="home-title" className="home-heading" tabIndex={-1}>
                <span>読む速さは、</span>
                <span>ひとつじゃない。</span>
              </h1>
              <p className="home-lead">
                Crestは、文章を意味のまとまりごとに送り、あなたの反応に合わせて
                表示時間を整えるリーダーです。追いつけない瞬間に、画面を押すだけ。
              </p>
              <ul className="home-facts" aria-label="Crestの特徴">
                <li>アカウント不要</li>
                <li>日本語・English</li>
                <li>文章は端末内で処理</li>
              </ul>
            </div>

            <form id="try-crest" className="home-form" aria-busy={isPreparing} onSubmit={handleSubmit}>
              <div className="home-input-heading">
                <label className="home-label" htmlFor="reading-text">読む文章</label>
                <div className="home-input-tools">
                  <span className="home-character-count">{characterCount.toLocaleString("ja-JP")}文字</span>
                  <button
                    type="button"
                    className="home-clipboard"
                    disabled={isPreparing || isReadingClipboard}
                    aria-busy={isReadingClipboard}
                    onClick={handleClipboard}
                  >
                    {isReadingClipboard ? "読み込み中…" : "クリップボードから読み込む"}
                  </button>
                </div>
              </div>
              <textarea
                ref={textareaRef}
                id="reading-text"
                className="home-textarea"
                value={text}
                readOnly={isPreparing}
                onChange={(event) => {
                  clipboardRequestRef.current += 1;
                  setIsReadingClipboard(false);
                  setText(event.target.value);
                  setClipboardMessage(null);
                }}
                onFocus={() => setIsEditing(true)}
                onBlur={handleTextBlur}
                placeholder="記事、メモ、教材の本文を貼り付ける"
                aria-describedby="reading-text-help reading-text-status"
              />
              <div className="home-input-meta">
                <p id="reading-text-help" className="home-input-help">
                  貼り付けた文章はサーバーへ送信しません。
                </p>
                <p id="reading-text-status" className="home-input-status" role="status" aria-live="polite">
                  {clipboardMessage ?? " "}
                </p>
              </div>
              <fieldset className="home-lang-fieldset">
                <legend>文章の言語</legend>
                <div className="home-lang">
                {(["auto", "ja", "en"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="home-lang-option"
                    aria-pressed={langChoice === value}
                    disabled={isPreparing}
                    onClick={() => setLangChoice(value)}
                  >
                    {value === "auto" ? "自動" : value === "ja" ? "日本語" : "English"}
                  </button>
                ))}
                </div>
              </fieldset>
              <div
                className="home-actions"
                onPointerDownCapture={() => { homeActionPointerRef.current = true; }}
                onPointerUpCapture={() => { homeActionPointerRef.current = false; }}
                onPointerCancelCapture={() => { homeActionPointerRef.current = false; }}
              >
                <button
                  type="button"
                  className={`home-sample${characterCount === 0 ? " home-action--primary" : ""}`}
                  disabled={isPreparing}
                  onClick={handleSample}
                >
                  サンプル文章を読む
                </button>
                <button
                  type="button"
                  className="home-keyboard-close"
                  hidden={!isEditing}
                  onClick={closeKeyboard}
                >
                  キーボードを閉じる
                </button>
                <button
                  type="submit"
                  className={`home-submit${characterCount > 0 ? " home-action--primary" : ""}`}
                  disabled={isPreparing || characterCount === 0}
                >
                  {isPreparing ? "読みやすい形に準備中…" : "この文章を読む"}
                </button>
              </div>
              {isPreparing ? (
                <p className="home-preparing" role="status">文章を意味のまとまりに分けています。</p>
              ) : null}
              {error !== null ? <p className="home-error" role="alert">{error}</p> : null}
            </form>
          </div>
        </section>

        <LandingStory isPreparing={isPreparing} onSample={handleSample} />
      </main>

      <footer className="home-footer">
        <p>CREST — 意味のまとまりと反応から、表示時間を整えるリーダー。</p>
        <a href="https://github.com/Crazykimwipe/Crest" target="_blank" rel="noreferrer">
          GitHubで設計とコードを見る
        </a>
      </footer>
    </div>
  );
}
