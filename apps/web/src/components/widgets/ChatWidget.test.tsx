import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../state/AuthContext";
import { ChatWidget } from "./ChatWidget";
import styles from "./ChatWidget.module.css";

vi.mock("../../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../../api/endpoints")>("../../api/endpoints");
  return {
    ...actual,
    chat: vi.fn()
  };
});

describe("ChatWidget", () => {
  it("uses fullscreen wrapper only when open", () => {
    const { container } = render(
      <AuthProvider>
        <ChatWidget />
      </AuthProvider>
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass(styles.root);
    expect(root).not.toHaveClass(styles.rootOpen);

    fireEvent.click(screen.getByRole("button", { name: "Ask Straits" }));
    expect(root).toHaveClass(styles.rootOpen);
  });
});
