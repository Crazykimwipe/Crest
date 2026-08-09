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
  theme: Theme;
  onThemeChange(theme: Theme): void;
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
    theme,
    onThemeChange,
    onBack,
  } = props;
  const geometry = buildTerrainGeometry(terrain, events, VIEW_WIDTH, VIEW_HEIGHT);
  const summary = summarizeSession(events);
  const speedDifference = previousMetrics === null
    ? null
    : formatPercentDifference(summary.finalSpeed, previousMetrics.finalSpeed);
  const paceDifference = previousMetrics === null
    ? null
    : formatPercentDifference(summary.chunksPerMinute, previousMetrics.chunksPerMinute);

  return (
    <main className="result-shell">
      <ThemeSwitcher theme={theme} onChange={onThemeChange} />
      <div className="result-heading" aria-hidden="true">CREST</div>

      <section className="result-body">
        <svg
          className="result-terrain"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="この文章の地形と、ブレーキを踏んだ位置"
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
          稜線 = 予測した処理の重さ · 印 = 実際にブレーキを踏んだ位置
        </p>

        <dl className="result-stats">
          <div>
            <dt>読了</dt>
            <dd>{formatDuration(summary.elapsedMs)}</dd>
          </div>
          <div>
            <dt>巡航</dt>
            <dd>
              {summary.finalSpeed.toFixed(2)}×
              {speedDifference === null ? null : (
                <small className="result-comparison">
                  前回比 {speedDifference}
                </small>
              )}
            </dd>
          </div>
          <div>
            <dt>チャンク毎分</dt>
            <dd>
              {Math.round(summary.chunksPerMinute)}
              {paceDifference === null ? null : (
                <small className="result-comparison">
                  前回比 {paceDifference}
                </small>
              )}
            </dd>
          </div>
          <div>
            <dt>ブレーキ</dt>
            <dd>{summary.brakeCount}</dd>
          </div>
          <div>
            <dt>自動化</dt>
            <dd>{automatizedCount}</dd>
          </div>
        </dl>
      </section>

      <button type="button" className="result-back" onClick={onBack}>
        次の文章へ
      </button>
    </main>
  );
}
