import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../state/AuthContext";
import { Layout } from "./Layout";

vi.mock("../widgets/ChatWidget", () => ({
  ChatWidget: () => <div data-testid="chat-widget" />
}));

describe("Layout", () => {
  it("keeps the mobile menu out of the accessibility tree when closed", () => {
    const { container } = render(
      <MemoryRouter>
        <AuthProvider>
          <Layout>
            <div>Page</div>
          </Layout>
        </AuthProvider>
      </MemoryRouter>
    );

    const drawer = container.querySelector('aside[aria-label="Mobile menu"]') as HTMLElement;
    expect(drawer).toHaveAttribute("hidden");
    expect(drawer).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(drawer).not.toHaveAttribute("hidden");
    expect(drawer).toHaveAttribute("aria-hidden", "false");
  });
});
