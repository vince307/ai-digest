import { Fragment } from "react";

const TOPICS = ["Claude Code", "Cursor", "MCP", "Agenci", "Workflows"];

export function Topics() {
  return (
    <section className="topics wrap" aria-label="Tematy">
      <span>MNIEJ FOMO. WIĘCEJ PRAKTYKI.</span>
      <div>
        {TOPICS.map((topic, i) => (
          <Fragment key={topic}>
            {i > 0 && <i aria-hidden="true">/</i>}
            {topic}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
