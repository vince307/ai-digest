import { describe, expect, it } from "vitest";
import { copyForSlack } from "./copy-for-slack";

describe("copyForSlack", () => {
  it("turns headings and emphasis into Slack mrkdwn", () => {
    expect(copyForSlack("## Context\n\nSome **bold**, _it_ and ~~gone~~.")).toBe(
      "*Context*\n\nSome *bold*, _it_ and ~gone~.",
    );
  });
  it("keeps code, escaped, and fenced blocks", () => {
    expect(copyForSlack("Use `<b>` now\n\n```\na < b\n```")).toBe("Use `&lt;b&gt;` now\n\n```\na &lt; b\n```");
  });
  it("renders http(s) links as <url|label>; a javascript: link never becomes a Slack link", () => {
    const out = copyForSlack("[a|b](https://x.com/p?q=1|2) and [bad](javascript:alert(1))");
    expect(out).toBe("<https://x.com/p?q=1%7C2|a¦b> and [bad](javascript:alert(1))");
    expect(out).not.toContain("<javascript");
  });
  it("renders lists with bullets and numbers, and quotes", () => {
    expect(copyForSlack("- one\n- two\n\n3. three\n4. four\n\n> quoted")).toBe(
      "• one\n• two\n\n3. three\n4. four\n\n> quoted",
    );
  });
  it("makes a mention inert by escaping &, < and >", () => {
    expect(copyForSlack("Ping <!channel> & <@U123>")).toBe("Ping &lt;!channel&gt; &amp; &lt;@U123&gt;");
  });
});
