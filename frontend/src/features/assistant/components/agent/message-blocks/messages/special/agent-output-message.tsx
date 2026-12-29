// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { Box } from "@radix-ui/themes";
import { memo } from "react";

import type { AgentMessage } from "@/lib/agent.types";

import { AgentMarkdownContent } from "../../../agent-markdown-content";
import { TavernDisplay } from "../../../tavern-display";
import { MessageCardShell } from "../../shared/message-shell";

interface AgentOutputMessageProps {
  message: AgentMessage;
}

function AgentOutputMessageView({ message }: AgentOutputMessageProps) {
  return (
    <MessageCardShell isStreaming={message.isStreaming || undefined}>
      {message.content ? (
        <Box className="agent-output-content">
          <TavernDisplay message={message}>
            <AgentMarkdownContent
              content={message.content}
              isStreaming={message.isStreaming}
              className="agent-markdown-content"
            />
          </TavernDisplay>
        </Box>
      ) : null}
    </MessageCardShell>
  );
}

export const AgentOutputMessage = memo(AgentOutputMessageView);
