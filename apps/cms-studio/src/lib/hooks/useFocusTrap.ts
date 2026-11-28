"use client";

import { useEffect, type RefObject } from "react";
import { focusIsLost, pickFocusTarget } from "./focusTarget";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const trapStack: HTMLElement[] = [];

/**
 * While active: moves focus into the container, keeps Tab / Shift+Tab inside it (also when focus has dropped
 * out, e.g. the focused button became disabled), and returns focus to the previously focused element when deactivated.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active || !ref.current) return;
    const container = ref.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    trapStack.push(container);

    const usable = (el: HTMLElement) => !(el as HTMLButtonElement).disabled && (el.offsetParent !== null || el === document.activeElement);
    const focusables = () => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(usable);
    const target = () =>
      pickFocusTarget<HTMLElement>({ autofocus: container.querySelector<HTMLElement>("[data-autofocus]"), focusables: focusables(), panel: container, usable });

    target().focus();

    // A focused button that becomes disabled (e.g. Cancel while saving) drops focus to the page: bring it back.
    const observer = new MutationObserver(() => {
      if (trapStack[trapStack.length - 1] !== container) return;
      if (focusIsLost(document.activeElement, document.body, container.contains(document.activeElement))) target().focus();
    });
    observer.observe(container, { attributes: true, attributeFilter: ["disabled"], subtree: true, childList: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || trapStack[trapStack.length - 1] !== container) return;
      const items = focusables();
      const inside = container.contains(document.activeElement);
      if (focusIsLost(document.activeElement, document.body, inside) || items.length === 0) {
        e.preventDefault();
        target().focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === container)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      observer.disconnect();
      const i = trapStack.lastIndexOf(container);
      if (i !== -1) trapStack.splice(i, 1);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [active, ref]);
}
