import "@testing-library/jest-dom/vitest";

// jsdom doesn't implement PointerEvent / pointer capture, which some UI
// primitives rely on to open/close. Polyfill just enough for those
// interactions to work under fireEvent/userEvent.
if (typeof window !== "undefined") {
  if (!("PointerEvent" in window)) {
    class PointerEvent extends MouseEvent {}
    // @ts-expect-error - minimal jsdom polyfill
    window.PointerEvent = PointerEvent;
  }
  if (!window.HTMLElement.prototype.hasPointerCapture) {
    window.HTMLElement.prototype.hasPointerCapture = () => false;
  }
  if (!window.HTMLElement.prototype.releasePointerCapture) {
    window.HTMLElement.prototype.releasePointerCapture = () => {};
  }
  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = () => {};
  }
}
