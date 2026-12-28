"use client";

import * as React from "react";
import { AiAssistantDrawer } from "./AiAssistantDrawer";

export function AiAssistantTrigger() {
  const [isOpen, setIsOpen] = React.useState(false);
  const [initialPrompt, setInitialPrompt] = React.useState<string | null>(null);

  React.useEffect(() => {
    const handleOpenAI = (e: CustomEvent<{ prompt?: string }>) => {
      if (e.detail?.prompt) {
        setInitialPrompt(e.detail.prompt);
      }
      setIsOpen(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+J or Cmd+J to toggle AI Assistant
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener(
      "open-ai-assistant" as unknown as keyof WindowEventMap,
      handleOpenAI as EventListener
    );
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener(
        "open-ai-assistant" as unknown as keyof WindowEventMap,
        handleOpenAI as EventListener
      );
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <AiAssistantDrawer
      isOpen={isOpen}
      onClose={() => {
        setIsOpen(false);
        setInitialPrompt(null);
      }}
      initialPrompt={initialPrompt}
    />
  );
}
