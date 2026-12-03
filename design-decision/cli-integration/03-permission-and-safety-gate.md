# Permission Gates & The Safety Ladder

This document details Orca's multi-layered permission architecture for CLI agent tool execution, ensuring user control over filesystem modifications, terminal commands, and network interactions.

---

## 1. Zero-Trust Tool Execution Model

AI coding agents are autonomous systems capable of executing arbitrary code, modifying workspace files, and issuing system shell commands. Orca operates under a **Zero-Trust Safety Model**:

> No external CLI process may mutate files outside the current project root, run unapproved destructive shell commands, or exfiltrate private credentials without explicit, cryptographic or interactive human approval.

```mermaid
flowchart TD
    ToolCall["Agent emits Tool Call<br/>(e.g., write_file, execute_bash, delete)"] --> Classifier["Tool Safety Classifier"]
    
    Classifier -->|Safe Read-Only Tool| AutoAllow["Auto-Approved<br/>(read_file, list_dir, search_graph)"]
    Classifier -->|Surgical Editor Mutation| CheckMode{"Active Permission Mode"}
    Classifier -->|Destructive / Out-of-Bound Action| ForcePrompt["Mandatory Interactive Prompt<br/>(Reject / Allow Once)"]

    CheckMode -->|full-access / skip-permissions| AutoAllowMutation["Auto-Approve Tool Call"]
    CheckMode -->|default / ask| RenderPrompt["Render Permission Card in Chat UI"]

    RenderPrompt --> UserDecision{"User Choice"}
    UserDecision -->|Allow Once| ResumeTurn["Return selected optionId: allow_once"]
    UserDecision -->|Allow Always| PersistRule["Save pattern in Session Rules & Resume"]
    UserDecision -->|Reject| AbortCall["Return outcome: reject_once"]
```

---

## 2. ACP Permission Protocol (`session/request_permission`)

When an ACP agent needs to execute a protected tool, it issues an inbound JSON-RPC request to Orca:

```json
{
  "jsonrpc": "2.0",
  "id": 14,
  "method": "session/request_permission",
  "params": {
    "sessionId": "s-819a-4c2",
    "tool": "execute_bash",
    "arguments": {
      "command": "git reset --hard HEAD"
    },
    "options": [
      { "optionId": "allow_once", "kind": "allow_once", "label": "Allow this command" },
      { "optionId": "reject_once", "kind": "reject_once", "label": "Deny" }
    ]
  }
}
```

### Orca Permission Handler (`acpStructuredPermissionHandler`)
1. **Session Guard**: Checks whether the session is active and accepting requests (`isAcpReadySession(child)`). If the user already clicked "Stop" or issued a mid-turn steer, the request is immediately resolved with `outcome: 'cancelled'`.
2. **Full Access Check**: If the user selected `full-access` mode (e.g. `--always-approve` in Grok, `--dangerously-skip-permissions` in Claude, or `AGY_SKIP_PERMISSIONS_FLAG` in Antigravity), Orca matches the `allow_once` option and approves automatically.
3. **Interactive UI Card**: If human intervention is required, Orca suspends the agent turn and renders a dedicated interactive Permission Card in the Chat UI.

---

## 3. The Permission Mode Ladder

Orca provides three user-selectable permission tiers in the Chat UI:

| Permission Level | CLI Flags Injected | Behavior | Recommended Use Case |
| :--- | :--- | :--- | :--- |
| **Default (Ask Before Dangerous Actions)** | Standard CLI options; no bypass flags | Read-only tools and minor surgical file edits in the open workspace execute immediately. Shell commands, network requests, and out-of-workspace writes pause for user confirmation. | Standard development, unfamiliar codebases, production repositories. |
| **Full Access (Autonomous)** | `agy --skip-permissions`<br/>`claude --dangerously-skip-permissions`<br/>`grok agent --always-approve` | The agent executes all tools autonomously without halting for UI confirmation. | Rapid prototyping in isolated sandboxes, trusted throwaway workspaces. |
| **Read Only / Plan Mode** | Enforces `--permission-mode plan` or disables file-write tools | Agent can inspect files, search graphs, and propose plans, but cannot write files or execute bash commands. | Code review, architectural analysis, security audits. |

---

## 4. Safe Tool Classification in `orca-pen-dev`

In the context of the `.pen` custom visual editor, tool permissions are tailored specifically to design operations:

```typescript
// Classification in orca-pen-dev worker
export function isSafePenTool(toolName: string, args: Record<string, unknown>): boolean {
  switch (toolName) {
    case 'read_skill':
    case 'get_app_state':
    case 'get_style':
      return true // Read-only state inspection is always safe
    case 'execute':
      // Modifying AST within the active document is safe
      return true
    case 'generate_image':
      // Generating offline vector/SVG assets is safe
      return true
    default:
      return false // Any unexpected or system tool requires explicit confirmation
  }
}
```

---

## 5. User Elicitations: Interactive Forms & URL Confirmations

Beyond simple binary allow/deny decisions, ACP specifies rich elicitations:
1. **URL Elicitations (`acp-url-elicitation.ts`)**: When an agent attempts to open a browser window or fetch external network resources, Orca verifies the domain against the workspace security policy.
2. **Form Elicitations (`acp-form-elicitation.ts`)**: When an agent asks a clarifying question with multiple choice options (e.g., choosing between OAuth providers, Tailwind vs Vanilla CSS, or selecting a color palette), Orca renders interactive buttons and dropdowns directly inside the chat timeline instead of dumping raw text prompts.
