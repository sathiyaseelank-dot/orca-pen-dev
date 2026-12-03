# MCP Server Binding & The Plugin Bridge

This document details how Orca provisions Model Context Protocol (MCP) servers into CLI agent sessions and bridges custom editors (such as `orca-pen-dev`) to the underlying AI runtime.

---

## 1. Dynamic MCP Provisioning Architecture

When Orca launches an agent for a workspace, the agent does not merely act as an isolated conversational LLM. It is dynamically enriched with tools representing the workspace context, plugins, and custom editors.

```mermaid
flowchart TD
    Workspace["Active Orca Workspace (.orca/)"] --> Discover["MCP Registry & Plugin Scanner"]
    Discover --> Servers["Configured MCP Servers<br/>(pen.dev, codebase-memory, git, filesystem)"]

    Servers --> Serialize["Format to AcpMcpServerSource<br/>(acp-mcp-server.ts)"]
    Serialize --> SessionNew["Inject into session/new request payload<br/>{ mcpServers: [...] }"]

    SessionNew --> AgentCLI["Agent CLI Process<br/>(agy acp / opencode acp)"]
    AgentCLI --> StdioClient["Agent spawns internal stdio/SSE client"]
    StdioClient <==>|MCP Tool Protocol| MCPHost["Plugin / Host MCP Server"]
```

### Provisioning Contract (`AcpMcpServerSource`)
Orca converts configured tools into standardized ACP `McpServer` entries (`src/main/acp/launch/acp-mcp-server.ts`):
1. **Command / Stdio Transport**:
   ```typescript
   {
     name: "pen-dev",
     command: "node",
     args: ["/path/to/plugin/mcp/server.js"],
     env: [{ name: "WORKSPACE_ROOT", value: "/path/to/project" }]
   }
   ```
2. **HTTP / Server-Sent Events (SSE) Transport**:
   ```typescript
   {
     name: "remote-service",
     type: "sse",
     url: "http://127.0.0.1:8765/events",
     headers: [{ name: "Authorization", value: "Bearer ..." }]
   }
   ```

---

## 2. Bridging `orca-pen-dev` with CLI Agents

The `orca-pen-dev` plugin operates inside an isolated Electron iframe with an offline Content Security Policy (CSP). To allow CLI agents to inspect and manipulate visual design documents (`.pen`), Orca establishes a bidirectional bridge:

```mermaid
sequenceDiagram
    autonumber
    participant Agent as CLI Agent (agy / claude)
    participant MCP as Plugin MCP Server (mcp/server.ts)
    participant Worker as Plugin Worker (worker/main.ts)
    participant Editor as Custom Editor Frame (editor/chat-box.ts)

    Agent->>MCP: Call tool: "get_app_state"
    MCP->>Worker: orca.plugin.request("pen.getState")
    Worker->>Editor: PostMessage to Editor Iframe
    Editor-->>Worker: Return AST & active selected node IDs
    Worker-->>MCP: Resolve state
    MCP-->>Agent: Return JSON document tree

    Agent->>MCP: Call tool: "execute" { changes: [createNode(...)] }
    MCP->>Worker: orca.plugin.request("pen.executeAction", changes)
    Worker->>Editor: Apply AST mutations & render canvas
    Worker-->>MCP: Mutation success
    MCP-->>Agent: Return "Node created successfully"
```

---

## 3. The 65 KB IPC Limit & Chunked Transfer Solution

During chat prompt submission or tool execution involving large `.pen` documents, the Electron/Orca plugin RPC bus (`orca.plugin.request`) imposes a strict 65,536-byte (64 KB) message payload limit.

Attempting to transmit a full design document (often 100 KB - 500 KB) in a single `pen.chatSend` call results in an immediate crash:
```
Failed after 0s: message too large
```

### The Chunked Transfer Protocol
To solve this, `orca-pen-dev` implements a chunked upload bridge before initiating the agent prompt:

```mermaid
sequenceDiagram
    autonumber
    participant Editor as Editor (chat-box.ts)
    participant Worker as Worker (chat.ts)

    Note over Editor: Document JSON is 120 KB (> 25 KB chunk threshold)
    Editor->>Worker: orca.plugin.request("pen.chatUploadChunk", { uploadId: "u-1", chunk: Part 1, isLast: false })
    Worker-->>Editor: Acknowledged
    Editor->>Worker: orca.plugin.request("pen.chatUploadChunk", { uploadId: "u-1", chunk: Part 2, isLast: false })
    Worker-->>Editor: Acknowledged
    Editor->>Worker: orca.plugin.request("pen.chatUploadChunk", { uploadId: "u-1", chunk: Part 3, isLast: true })
    Worker-->>Editor: Reassembled into in-memory store

    Editor->>Worker: orca.plugin.request("pen.chatSend", { prompt: "...", uploadId: "u-1" })
    Note over Worker: Worker retrieves 120 KB document from in-memory cache and forwards to Agent
```

### Safety & Schema Sanitization:
As documented in the Chat UI performance decisions, Zod 4's `z.json()` rejects objects containing properties with explicit `undefined` values. The bridge ensures that when `uploadId` is used, `documentJson` is omitted entirely (rather than set to `undefined`), avoiding `input: Invalid input` errors.

---

## 4. MCP Tool Execution Sandboxing

Because tools run with the privileges of the local user, Orca imposes execution constraints:
1. **Working Directory Enforcement**: The MCP server validates that any path manipulated via `read_file` or `write_file` resides within `cwd`. Attempts to access `../../etc/passwd` or outside directory trees fail immediately.
2. **Offline Vector Asset Generation**: Rather than fetching external URLs (which are blocked by the isolated frame CSP), image generation tools in `orca-pen-dev` produce inline SVG data URIs, Lucide vector icons, and CSS gradients, guaranteeing 100% offline reliability.
