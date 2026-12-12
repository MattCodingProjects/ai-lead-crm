import { describe, expect, it } from "vitest";
import { renderReplyHtml } from "@/lib/email/send";

describe("renderReplyHtml", () => {
  it("includes the body text and signature", () => {
    const html = renderReplyHtml("Thanks for reaching out.", "Greyline Group · Cape Town");
    expect(html).toContain("Thanks for reaching out.");
    expect(html).toContain("Greyline Group · Cape Town");
  });

  it("escapes HTML in the body instead of rendering it live", () => {
    const html = renderReplyHtml("<b>x</b> & y", "sig");
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("&amp; y");
    // No raw, unescaped ampersand should sneak through as a bare "&" followed
    // by something that isn't already an entity.
    expect(html).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/);
  });

  it("escapes HTML in the signature", () => {
    const html = renderReplyHtml("body", "<script>alert(1)</script>");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("never contains a script tag", () => {
    const html = renderReplyHtml("<script>evil()</script>", "<script>evil()</script>");
    expect(html.toLowerCase()).not.toContain("<script");
  });

  it("splits blank-line-separated paragraphs into multiple <p> tags", () => {
    const html = renderReplyHtml("First paragraph.\n\nSecond paragraph.\n\nThird.", "sig");
    // The signature is also rendered in its own <p>, so count body paragraphs
    // by their distinct margin style rather than all <p> tags.
    const count = (html.match(/<p style="margin:0 0 16px;">/g) ?? []).length;
    expect(count).toBe(3);
    expect(html).toContain("First paragraph.");
    expect(html).toContain("Second paragraph.");
    expect(html).toContain("Third.");
  });

  it("converts a single newline within a paragraph into a <br>", () => {
    const html = renderReplyHtml("Line one\nLine two", "sig");
    expect(html).toContain("Line one<br>Line two");
  });

  it("returns a full HTML document", () => {
    const html = renderReplyHtml("hi", "sig");
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain("<html>");
    expect(html).toContain("<body");
    expect(html).toContain("</html>");
  });
});
