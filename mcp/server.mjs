#!/usr/bin/env node
// Stdio MCP server exposing surgical canvas mutation and inspection tools.
// JSON-RPC 2.0 over stdin/stdout.
import { createInterface } from 'node:readline'
import {
  handleGetDocumentOutline,
  handleGetNode,
  handleFindNodes,
  handleInsertElement,
  handlePatchNode,
  handleReplaceElement,
  handleDeleteElement,
  handleMoveElement
} from './tools.ts'

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

export const TOOLS = [
  {
    name: 'get_document_outline',
    description:
      'Inspect the hierarchical structure of a .pen design file (top-level screens, frames, components, and IDs). Consumes ~95% less tokens than reading full JSON.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Optional path to .pen file (defaults to design.pen in cwd).' },
        depth: { type: 'number', description: 'Max traversal depth (default 3).', default: 3 }
      }
    }
  },
  {
    name: 'get_node',
    description: 'Get the detailed JSON data of a specific node by its ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID of the node to retrieve.' },
        depth: { type: 'number', description: 'Depth of children to return (default 2).', default: 2 },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      },
      required: ['id']
    }
  },
  {
    name: 'find_nodes',
    description: 'Search nodes in the design by name, type, or text content.',
    inputSchema: {
      type: 'object',
      properties: {
        namePattern: { type: 'string', description: 'Regex or substring to match node name.' },
        type: {
          type: 'string',
          description: 'Filter by node type: frame, text, rectangle, ellipse, icon, note, path, group.'
        },
        textContent: { type: 'string', description: 'Substring to match text node content.' },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      }
    }
  },
  {
    name: 'insert_element',
    description:
      'Surgically insert a new element (button, text, frame, input, etc.) into an existing screen or container without affecting sibling nodes or other screens.',
    inputSchema: {
      type: 'object',
      properties: {
        parentId: { type: 'string', description: 'ID of the parent frame or container (or "root").' },
        node: {
          type: 'object',
          description: 'The node specification: type, name, and properties (fill, layout, width, height, etc.).',
          properties: {
            type: { type: 'string', description: 'Node type (frame, text, rectangle, icon, etc.)' },
            name: { type: 'string', description: 'Human readable node name' }
          },
          required: ['type']
        },
        index: { type: 'number', description: 'Optional position index in parent children list.' },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      },
      required: ['parentId', 'node']
    }
  },
  {
    name: 'patch_node',
    description:
      'Surgically update properties of an existing node (content, fill, width, height, cornerRadius, gap, padding) without touching children or sibling nodes.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID of the node to update.' },
        patch: { type: 'object', description: 'Partial object containing only properties to change.' },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      },
      required: ['id', 'patch']
    }
  },
  {
    name: 'replace_element',
    description: 'Replace an existing node or component subtree with a new node specification.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID of the node to replace.' },
        newNode: {
          type: 'object',
          description: 'New node specification.',
          required: ['type']
        },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      },
      required: ['id', 'newNode']
    }
  },
  {
    name: 'delete_element',
    description: 'Safely delete a node by ID from the design document.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID of the node to delete.' },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      },
      required: ['id']
    }
  },
  {
    name: 'move_element',
    description: 'Move a node to a different parent container or change its ordering index among siblings.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID of the node to move.' },
        targetParentId: { type: 'string', description: 'New parent container ID (or "root").' },
        index: { type: 'number', description: 'New index position in parent.' },
        filePath: { type: 'string', description: 'Optional path to .pen file.' }
      },
      required: ['id']
    }
  }
]

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

function textResult(data, isError = false) {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2)
  return { content: [{ type: 'text', text }], isError }
}

export async function handleMcpRequest(message, cwd = process.cwd()) {
  switch (message.method) {
    case 'initialize': {
      const requested = message.params?.protocolVersion
      return {
        protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : SUPPORTED_PROTOCOL_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'pen-dev', version: '0.1.0' }
      }
    }
    case 'ping':
      return {}
    case 'tools/list':
      return { tools: TOOLS }
    case 'tools/call': {
      const toolName = message.params?.name
      const args = message.params?.arguments ?? {}
      try {
        switch (toolName) {
          case 'get_document_outline':
            return textResult(await handleGetDocumentOutline(args, cwd))
          case 'get_node':
            return textResult(await handleGetNode(args, cwd))
          case 'find_nodes':
            return textResult(await handleFindNodes(args, cwd))
          case 'insert_element':
            return textResult(await handleInsertElement(args, cwd))
          case 'patch_node':
            return textResult(await handlePatchNode(args, cwd))
          case 'replace_element':
            return textResult(await handleReplaceElement(args, cwd))
          case 'delete_element':
            return textResult(await handleDeleteElement(args, cwd))
          case 'move_element':
            return textResult(await handleMoveElement(args, cwd))
          default:
            return textResult(`Unknown tool: ${toolName}`, true)
        }
      } catch (error) {
        return textResult(String(error?.message ?? error), true)
      }
    }
    default:
      throw Object.assign(new Error(`Method not found: ${message.method}`), { code: -32601 })
  }
}

// Only start stdio listener if executed directly
if (process.argv[1] && process.argv[1].endsWith('server.mjs')) {
  const lines = createInterface({ input: process.stdin })
  lines.on('line', (line) => {
    if (!line.trim()) return
    let message
    try {
      message = JSON.parse(line)
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
      return
    }
    if (message.id === undefined || message.id === null) return
    handleMcpRequest(message)
      .then((result) => send({ jsonrpc: '2.0', id: message.id, result }))
      .catch((error) =>
        send({
          jsonrpc: '2.0',
          id: message.id,
          error: { code: error.code ?? -32603, message: String(error?.message ?? error) }
        })
      )
  })
}
