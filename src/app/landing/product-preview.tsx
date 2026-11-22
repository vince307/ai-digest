"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { LandingMark } from "./landing-mark";
import { PREVIEW_EXAMPLES } from "./preview-examples";
import { nextTab } from "./tabs";

export function ProductPreview() {
  const [index, setIndex] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const example = PREVIEW_EXAMPLES[index]!;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const target = nextTab(event.key, current, PREVIEW_EXAMPLES.length);
    if (target === null) return;
    event.preventDefault();
    setIndex(target);
    tabRefs.current[target]?.focus();
  }

  return (
    <section className="product-section wrap" id="podglad" aria-labelledby="preview-heading">
      <div className="section-meta">
        <h2 id="preview-heading">Tak wygląda mniej szumu.</h2>
        <span className="mono">INTERAKTYWNY PODGLĄD · DANE PRZYKŁADOWE</span>
      </div>
      <div className="product-frame">
        <div className="window-bar">
          <div className="window-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <span>AI Digest / Twój tydzień</span>
          <span className="live-tag">Wszystko w jednym miejscu</span>
        </div>
        <div className="app-layout">
          <aside className="app-sidebar" aria-hidden="true">
            <div className="brand small-brand">
              <LandingMark />
              AI Digest
            </div>
            <div className="app-nav active">
              <span>▦</span> Materiały
            </div>
            <div className="app-nav">
              <span>▤</span> Digesty
            </div>
            <div className="app-nav">
              <span>☷</span> Źródła
            </div>
            <div className="sidebar-bottom">
              <span className="avatar">K</span>
              <div>
                Twoja przestrzeń<small>Prywatna. Po Twojemu.</small>
              </div>
            </div>
          </aside>
          <div className="app-main">
            <div className="app-heading">
              <div>
                <span className="eyebrow">TWÓJ TYGODNIOWY PRZEGLĄD</span>
                <h3>Co warto zabrać do pracy?</h3>
              </div>
              <span className="week mono">W47 / 2026</span>
            </div>
            <div className="insight">
              <div className="insight-icon" aria-hidden="true">
                ✳
              </div>
              <div>
                <strong>Od oglądania do wdrażania.</strong>
                <p>Trzy materiały, trzy konkretne pomysły na Twój workflow.</p>
              </div>
              <span className="pill watch">✓ Warto obejrzeć</span>
            </div>
            <div className="preview-tabs" role="tablist" aria-label="Przykładowe materiały">
              {PREVIEW_EXAMPLES.map((item, i) => (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${item.id}`}
                  aria-selected={i === index}
                  aria-controls="sample-panel"
                  tabIndex={i === index ? 0 : -1}
                  onClick={() => setIndex(i)}
                  onKeyDown={(event) => onKeyDown(event, i)}
                >
                  {item.label}
                </button>
              ))}
              <span className="mono">3 wybrane materiały</span>
            </div>
            <div className="sample-grid" id="sample-panel" role="tabpanel" aria-labelledby={`tab-${example.id}`}>
              <article className="sample-article">
                <div className="sample-meta">
                  <span className="source-avatar">{example.avatar}</span>
                  <span>{example.source}</span>
                  <span className="mono">{example.duration}</span>
                </div>
                <h4>{example.title}</h4>
                <p className="sample-label">TL;DR — W MINUTĘ</p>
                <p>{example.summary}</p>
                <div className="takeaway">
                  <span className="sample-label">DO WYPRÓBOWANIA</span>
                  <p>{example.action}</p>
                </div>
                <div className="tag-row">
                  {example.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </article>
              <aside className="sample-chat">
                <div className="chat-heading">
                  <span className="chat-spark" aria-hidden="true">
                    ✳
                  </span>{" "}
                  Od wiedzy do działania
                </div>
                <div className="user-message">{example.question}</div>
                <div className="assistant-message">
                  <span className="sample-label">CLAUDE</span>
                  <p>{example.answer}</p>
                  <div className="code-block">{example.code}</div>
                  <p className="chat-note">Następny krok? Krótka checklista dla zespołu.</p>
                </div>
                <div className="fake-composer" aria-hidden="true">
                  Dopytaj o swój przypadek… <span>↑</span>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>
      <p className="preview-caption">Przykładowy materiał i rozmowa pokazują sposób działania produktu.</p>
    </section>
  );
}
