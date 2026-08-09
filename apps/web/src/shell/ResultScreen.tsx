import { useEffect, useRef } from "react";
import type { ReadEvent, TerrainPoint } from "@crest/engine";
import { buildTerrainGeometry } from "./terrainPath.js";
import { formatDuration, formatPercentDifference, summarizeSession } from "./sessionSummary.js";
import type { SessionMetrics } from "../profile/sessionMetrics.js";
import type { Theme } from "./theme.js";
import { ThemeSwitcher } from "./ThemeSwitcher.js";

const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 120;

export interface ResultScreenProps {
  terrain: readonly TerrainPoint[];
  events: readonly ReadEvent[];
  automatizedCount: number;
  previousMetrics: SessionMetrics | null;
  completed: boolean;
  theme: Theme;
  onThemeChange(theme: Theme): void;
  onReplay(): void;
  onBack(): void;
}

/**
 * 読了画面。地形の稜線に、実際にブレーキを踏んだ位置を重ねる。
 * 予測(山)と実測(印)が一致していれば、地形モデルが当たっているということ。
 */
export function ResultScreen(props: ResultScreenProps): JSX.Element {
  const {
    terrain,
    events,
    automatizedCount,
    previousMetrics,
    completed,
    theme,
    onThemeChange,
    onReplay,
    onBack,
  } = props;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const geometry = buildTerrainGeometry(terrain, events, VIEW_WIDTH, VIEW_HEIGHT);
  const summary = summarizeSession(events);
  const speedDifference = !completed || previousMetrics === null
    ? null
    : formatPercentDifference(summary.finalSpeed, previousMetrics.finalSpeed);
  const paceDifference = !completed || previousMetrics === null
    ? null
    : formatPercentDifference(summary.chunksPerMinute, previousMetrics.chunksPerMinute);
  const resultSummary = !completed
    ? <>
        ここまでの反応を記録しました。今回は<wbr />
        <span className="phrase-nowrap">開始速度を変えていません。</span>
      </>
    : summary.brakeCount > 0
      ? "押した位置をもとに、次の文章の開始速度を調整しました。"
      : "今回の読み方をもとに、次の文章の開始速度を調整しました。";

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <main className="result-shell">
      <ThemeSwitcher theme={theme} onChange={onThemeChange} />
      <header className="result-header">
        <p className="result-brand" aria-hidden="true">CREST</p>
        <h1 ref={headingRef} id="result-title" className="result-heading" tabIndex={-1}>
          {completed ? "読み切りました" : "ここまで読みました"}
        </h1>
        <p className="result-summary">{resultSummary}</p>
      </header>

      <section className="result-body" aria-labelledby="result-title">
        <svg
          className="result-terrain"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={summary.brakeCount > 0
            ? "この文章の読みやすさの地形と、速度を整えた位置"
            : "この文章の読みやすさの地形"}
        >
          {geometry.area !== "" ? <path className="result-terrain-area" d={geometry.area} /> : null}
          {geometry.line !== "" ? <path className="result-terrain-line" d={geometry.line} /> : null}
          {geometry.brakes.map((brake, index) => (
            <circle
              key={`${brake.x}-${index}`}
              className="result-terrain-brake"
              cx={brake.x}
              cy={brake.y}
              r={3.5}
            />
          ))}
        </svg>
        <p className="result-legend">
          {summary.brakeCount > 0 ? (
            "山が高いほど長く表示した部分 · 点は画面を押して速度を整えた場所"
          ) : (
            <>
              山が高いほど長く表示した部分 · 今回は<wbr />
              <span className="phrase-nowrap">画面を押した記録はありません</span>
            </>
          )}
        </p>

        <dl className="result-stats result-stats--primary">
          <div className="result-stat--primary">
            <dt>読んだ時間</dt>
            <dd>{formatDuration(summary.elapsedMs)}</dd>
          </div>
          <div className="result-stat--primary">
            <dt>最後の速さ</dt>
            <dd>
              {summary.finalSpeed.toFixed(2)}×
              {speedDifference === null ? null : (
                <small className="result-comparison">
                  前回比 {speedDifference}
                </small>
              )}
            </dd>
          </div>
          <div className="result-stat--primary">
            <dt>1分で読んだまとまり</dt>
            <dd>
              {Math.round(summary.chunksPerMinute)}
              {paceDifference === null ? null : (
                <small className="result-comparison">
                  前回比 {paceDifference}
                </small>
              )}
            </dd>
          </div>
        </dl>
        <dl className="result-stats result-stats--supporting">
          <div className="result-stat--supporting">
            <dt>ゆっくりにした回数</dt>
            <dd>{summary.brakeCount}</dd>
          </div>
          <div className="result-stat--supporting">
            <dt>慣れたまとまり</dt>
            <dd>{automatizedCount}</dd>
          </div>
        </dl>
      </section>

      <div className="result-actions">
        <button type="button" className="result-replay" onClick={onReplay}>
          {completed ? "同じ文章をもう一度読む" : "最初からもう一度読む"}
        </button>
        <button type="button" className="result-back" onClick={onBack}>
          別の文章を読む
        </button>
      </div>
    </main>
  );
}
