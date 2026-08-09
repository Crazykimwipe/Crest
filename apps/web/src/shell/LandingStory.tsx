export interface LandingStoryProps {
  isPreparing: boolean;
  onSample(): void;
}

export function LandingStory({ isPreparing, onSample }: LandingStoryProps): JSX.Element {
  return (
    <>
      <section id="controls" className="landing-section landing-section--controls" aria-labelledby="controls-title">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">ONE SURFACE</p>
          <h2 id="controls-title">
            <span className="phrase-nowrap">読むことだけに、</span>
            <wbr />
            <span className="phrase-nowrap">集中する。</span>
          </h2>
          <p>
            速度を変えるために、メニューを開く<wbr />
            <span className="phrase-nowrap">必要はありません。</span>
            操作は読書面の中で完結します。
          </p>
        </div>
        <ol className="landing-controls">
          <li>
            <span className="landing-index" aria-hidden="true">01</span>
            <div><strong>押す</strong><span>少しゆっくり</span></div>
            <p>追いつけない瞬間に、画面のどこでも。</p>
          </li>
          <li>
            <span className="landing-index" aria-hidden="true">02</span>
            <div><strong>長押し</strong><span>止めて前後を見る</span></div>
            <p>離すと、その節の先頭から再開します。</p>
          </li>
          <li>
            <span className="landing-index" aria-hidden="true">03</span>
            <div><strong>上へ払う</strong><span>少し速く</span></div>
            <p>いまのペースに余裕があるときに。</p>
          </li>
        </ol>
      </section>

      <section id="terrain" className="landing-section landing-section--terrain" aria-labelledby="terrain-title">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">TERRAIN</p>
          <h2 id="terrain-title">
            <span className="phrase-nowrap">山が高いほど、</span>
            <wbr />
            <span className="phrase-nowrap">長く見せる。</span>
          </h2>
          <p>
            Crestは、長さ・語彙・構文などから、まとまりごとの表示時間を見積もります。
            その予測を一本の地形にして、現在地、残り時間、いまの倍率と並べます。
          </p>
        </div>
        <div className="landing-terrain-explainer" aria-label="読書中の地形の読み方">
          <p className="landing-terrain-equation">
            <span>地形の高さ</span><span aria-hidden="true">=</span><strong>Crestが見積もった表示時間</strong>
          </p>
          <dl>
            <div><dt>ここまで</dt><dd>通過した地形</dd></div>
            <div><dt>現在地</dt><dd>現在地のマーカー</dd></div>
            <div><dt>これから</dt><dd>未読の輪郭</dd></div>
          </dl>
        </div>
      </section>

      <section className="landing-section landing-section--after" aria-labelledby="after-title">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">AFTER READING</p>
          <h2 id="after-title">
            <span className="phrase-nowrap">読み終えたら、</span>
            <wbr />
            <span className="phrase-nowrap">速さの跡が残る。</span>
          </h2>
          <p>
            読了後は、地形に画面を押した場所を重ね、読んだ時間、最後の倍率、
            1分あたりのまとまりを表示します。<wbr />
            <span className="phrase-nowrap">点数ではありません。</span>
            どこで速さを変えたかを見返すための記録です。
          </p>
        </div>
        <dl className="landing-result-readout" aria-label="読了画面に残る記録">
          <div><dt>TIME</dt><dd>読んだ時間</dd></div>
          <div><dt>PACE</dt><dd>最後の倍率</dd></div>
          <div><dt>CHUNKS</dt><dd>1分あたりのまとまり</dd></div>
        </dl>
      </section>

      <section id="principle" className="landing-section landing-section--principle" aria-labelledby="principle-title">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">ADAPTATION</p>
          <h2 id="principle-title">
            <span className="phrase-nowrap">理解したふりを、</span>
            <wbr />
            <span className="phrase-nowrap">アプリにさせない。</span>
          </h2>
          <p>
            Crestは、クイズで理解度を採点しません。ブレーキや長押しを、次の表示時間を
            整えるための信号として使います。反応がなかったことだけで「理解した」とは決めません。
          </p>
        </div>
        <aside className="landing-privacy" aria-labelledby="privacy-title">
          <p className="landing-eyebrow">LOCAL FIRST</p>
          <h3 id="privacy-title">
            <span className="phrase-nowrap">読む文章は、</span>
            <wbr />
            <span className="phrase-nowrap">この端末の中に。</span>
          </h3>
          <p>
            文章の分割、地形の計算、反応からの調整はブラウザの中で行います。
            アカウントは不要。貼り付けた文章はサーバーへ送信しません。
          </p>
          <p className="landing-disclosure">
            Crestは理解度を測る<wbr />
            <span className="phrase-nowrap">アプリではありません。</span>
            読解力や読書速度への効果は、まだ測定していません。
          </p>
        </aside>
      </section>

      <section className="landing-final" aria-labelledby="final-title">
        <p className="landing-eyebrow">TRY CREST</p>
        <h2 id="final-title">
          <span className="phrase-nowrap">次に読む文章で、</span>
          <wbr />
          <span className="phrase-nowrap">試してみる。</span>
        </h2>
        <p>
          記事でも、メモでも、教材でも。まずはサンプル文章で、
          速さが合わない瞬間に一度押してください。
        </p>
        <div className="landing-final-actions">
          <button type="button" disabled={isPreparing} onClick={onSample}>
            サンプル文章を読む
          </button>
          <a href="#try-crest">自分の文章を貼り付ける</a>
        </div>
      </section>
    </>
  );
}
