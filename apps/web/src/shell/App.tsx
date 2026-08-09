import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { updateProfile } from "@crest/engine";
import type { Chunk, ReadEvent, TerrainPoint, UserProfile } from "@crest/engine";
import { bindReaderInput } from "../reader/input.js";
import { createReaderLoop } from "../reader/loop.js";
import type { ReaderChunk, ReaderFrameDriver, ReaderLoop, ReaderRenderer } from "../reader/loop.js";
import { createDomReaderRenderer } from "../reader/renderer.js";
import { createTerrainStripRenderer } from "../reader/terrain.js";
import { bindReaderChromeActivity, createReaderChromeController } from "../reader/readerChrome.js";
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
import { sampleTextFor } from "./sampleText.js";
import { isCompletedSession, summarizeSession } from "./sessionSummary.js";
import { ThemeSwitcher } from "./ThemeSwitcher.js";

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
}

export interface AppProps {
  initialTheme?: Theme;
}

/** React はホーム/結果の状態とマウント・破棄のみを持つ。読書ループの中身には触らない。 */
export function App({ initialTheme = "blue" }: AppProps): JSX.Element {
  const interactionRoot = useRef<HTMLElement>(null);
  const readerRoot = useRef<HTMLDivElement>(null);
  const terrainRoot = useRef<HTMLDivElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const frequencyRef = useRef<FrequencyExport | undefined>(undefined);

  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [text, setText] = useState("");
  const [langChoice, setLangChoice] = useState<"auto" | "ja" | "en">("auto");
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readerChromeVisible, setReaderChromeVisible] = useState(true);
  const [readerAnnouncement, setReaderAnnouncement] = useState("");

  useEffect(() => {
    frequencyRef.current = loadFrequency(localStorage);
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
    const terrainSurface = terrainRoot.current;
    const inputTarget = interactionRoot.current;
    if (surface === null || terrainSurface === null || inputTarget === null) return;

    let learned = false;
    let completionTimer: number | null = null;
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
    const announceSpeed = (action: string): void => {
      setReaderAnnouncement(`${action}。現在の速さ ${loop.speed.toFixed(2)}倍`);
    };
    const input = bindReaderInput(inputTarget, {
      brake(now): void {
        loop.brake(now);
        announceSpeed("ブレーキ");
      },
      hold(now): void {
        loop.hold(now);
        announceSpeed("停止");
      },
      resume(now): void {
        loop.resume(now);
        announceSpeed("再開");
      },
      accelerate(now): void {
        loop.accelerate(now);
        announceSpeed("ひとつ加速");
      },
      swipeAccelerate(now): void {
        loop.swipeAccelerate(now);
        announceSpeed("ひとつ加速");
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
    const chromeActivity = bindReaderChromeActivity(inputTarget, chrome);

    surface.focus();
    chrome.start();
    loop.start(performance.now());
    setReaderAnnouncement(`読書を開始しました。現在の速さ ${loop.speed.toFixed(2)}倍`);

    return () => {
      // 中断(戻る)でも学習を取りこぼさない。onFinish 済みなら learned で弾かれる。
      if (completionTimer !== null) window.clearTimeout(completionTimer);
      learn(loop.events);
      chromeActivity.destroy();
      chrome.destroy();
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
    const trimmed = sourceText.trim();
    if (trimmed.length === 0) {
      setError("文章を貼り付けてから読んでください。");
      return;
    }
    const worker = workerRef.current;
    if (worker === null) return;

    setError(null);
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
        setResult(null);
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

  if (session !== null) {
    return (
      <main ref={interactionRoot} className="reader-shell">
        <div
          className={`reader-heading reader-chrome reader-chrome--top${readerChromeVisible ? "" : " reader-chrome--hidden"}`}
          aria-hidden="true"
        >
          CREST
        </div>
        <div
          ref={readerRoot}
          className="reader-viewport"
          tabIndex={0}
          role="region"
          aria-label="適応型リーダー"
        />
        <div
          className={`reader-footer reader-chrome reader-chrome--bottom${readerChromeVisible ? "" : " reader-chrome--hidden"}`}
          aria-hidden={!readerChromeVisible}
        >
          <p className="reader-instruction">
            押す: ブレーキ · 長押し: 文脈 · 上へ / ↑: 速く
          </p>
          <button
            type="button"
            className="reader-back"
            tabIndex={readerChromeVisible ? 0 : -1}
            onClick={() => setSession(null)}
          >
            終える
          </button>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {readerAnnouncement}
        </p>
        <div
          ref={terrainRoot}
          className="reader-terrain-strip"
          role="group"
          aria-label="現在地と読書進捗"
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
        theme={theme}
        onThemeChange={handleThemeChange}
        onBack={() => setResult(null)}
      />
    );
  }

  return (
    <main className="home-shell">
      <ThemeSwitcher theme={theme} onChange={handleThemeChange} />
      <h1 className="home-heading">CREST</h1>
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
        <div className="home-actions">
          <button type="button" className="home-sample" disabled={isPreparing} onClick={handleSample}>
            サンプルで試す
          </button>
          <button type="submit" className="home-submit" disabled={isPreparing}>
            {isPreparing ? "準備中…" : "読む"}
          </button>
        </div>
        {error !== null ? <p className="home-error" role="alert">{error}</p> : null}
      </form>
    </main>
  );
}
