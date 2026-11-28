import { assert, test } from 'orca/testing'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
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
import { handleMcpRequest } from './server.mjs'

const SAMPLE_DOC = {
  version: '2.25',
  children: [
    {
      id: 'screen-login',
      type: 'frame',
      name: 'Login Screen',
      x: 0,
      y: 0,
      width: 390,
      height: 844,
      children: [
        { id: 'heading', type: 'text', name: 'Header Title', content: 'Sign In' },
        { id: 'input-user', type: 'rectangle', name: 'Username Input', width: 300, height: 48 },
        { id: 'btn-submit', type: 'rectangle', name: 'Submit Button', width: 300, height: 48, fill: '#3b82f6' }
      ]
    }
  ]
}

async function withTempPenFile<T>(run: (filePath: string, dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'pen-mcp-test-'))
  const filePath = join(dir, 'design.pen')
  await writeFile(filePath, JSON.stringify(SAMPLE_DOC, null, 2), 'utf8')
  try {
    return await run(filePath, dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('MCP: get_document_outline returns lightweight hierarchy', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const res = await handleGetDocumentOutline({ filePath }, dir)
    assert.equal(res.filePath, filePath)
    assert.equal(res.outline.includes('Login Screen'), true)
    assert.equal(res.outline.includes('Header Title'), true)
    assert.equal(res.outline.includes('Submit Button'), true)
  })
})

test('MCP: get_node retrieves specific node by ID', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const res = await handleGetNode({ id: 'btn-submit', filePath }, dir)
    assert.equal(res.node.id, 'btn-submit')
    assert.equal(res.node.name, 'Submit Button')
    assert.equal(res.node.fill, '#3b82f6')
  })
})

test('MCP: find_nodes searches by name pattern, type, and text content', async () => {
  await withTempPenFile(async (filePath, dir) => {
    // Search by type
    const texts = await handleFindNodes({ type: 'text', filePath }, dir)
    assert.equal(texts.count, 1)
    assert.equal(texts.nodes[0].id, 'heading')

    // Search by name pattern
    const buttons = await handleFindNodes({ namePattern: 'button', filePath }, dir)
    assert.equal(buttons.count, 1)
    assert.equal(buttons.nodes[0].id, 'btn-submit')

    // Search by text content
    const contentMatches = await handleFindNodes({ textContent: 'sign in', filePath }, dir)
    assert.equal(contentMatches.count, 1)
    assert.equal(contentMatches.nodes[0].content, 'Sign In')
  })
})

test('MCP: insert_element adds node into container without clobbering siblings', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const res = await handleInsertElement(
      {
        parentId: 'screen-login',
        node: {
          type: 'text',
          name: 'Forgot Password Link',
          content: 'Forgot Password?'
        },
        filePath
      },
      dir
    )

    assert.equal(res.success, true)
    assert.equal(res.parentId, 'screen-login')

    const updatedRaw = await readFile(filePath, 'utf8')
    const updated = JSON.parse(updatedRaw)
    const loginChildren = updated.children[0].children
    assert.equal(loginChildren.length, 4)
    assert.equal(loginChildren[3].name, 'Forgot Password Link')
    assert.equal(loginChildren[3].content, 'Forgot Password?')
    // Sibling elements preserved
    assert.equal(loginChildren.some((c: any) => c.id === 'heading'), true)
    assert.equal(loginChildren.some((c: any) => c.id === 'btn-submit'), true)
  })
})

test('MCP: patch_node updates properties safely in place', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const res = await handlePatchNode(
      {
        id: 'btn-submit',
        patch: {
          fill: '#10b981',
          width: 340
        },
        filePath
      },
      dir
    )

    assert.equal(res.success, true)
    assert.equal(res.updatedProperties.includes('fill'), true)

    const updatedRaw = await readFile(filePath, 'utf8')
    const updated = JSON.parse(updatedRaw)
    const btn = updated.children[0].children.find((c: any) => c.id === 'btn-submit')
    assert.equal(btn.fill, '#10b981')
    assert.equal(btn.width, 340)
  })
})

test('MCP: replace_element replaces target element while preserving hierarchy', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const res = await handleReplaceElement(
      {
        id: 'btn-submit',
        newNode: {
          type: 'frame',
          name: 'Custom Button Frame',
          layout: 'horizontal',
          gap: 8
        },
        filePath
      },
      dir
    )

    assert.equal(res.success, true)
    const updatedRaw = await readFile(filePath, 'utf8')
    const updated = JSON.parse(updatedRaw)
    const replaced = updated.children[0].children.find((c: any) => c.id === 'btn-submit')
    assert.equal(replaced.type, 'frame')
    assert.equal(replaced.name, 'Custom Button Frame')
    assert.equal(replaced.layout, 'horizontal')
  })
})

test('MCP: delete_element safely deletes node by ID', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const res = await handleDeleteElement({ id: 'input-user', filePath }, dir)
    assert.equal(res.success, true)

    const updatedRaw = await readFile(filePath, 'utf8')
    const updated = JSON.parse(updatedRaw)
    const loginChildren = updated.children[0].children
    assert.equal(loginChildren.length, 2)
    assert.equal(loginChildren.some((c: any) => c.id === 'input-user'), false)
  })
})

test('MCP: move_element moves node to a new parent', async () => {
  await withTempPenFile(async (filePath, dir) => {
    // Insert a new sub-frame card first
    await handleInsertElement(
      {
        parentId: 'screen-login',
        node: { id: 'card-form', type: 'frame', name: 'Form Card' },
        filePath
      },
      dir
    )

    // Move Submit Button inside Form Card
    const moveRes = await handleMoveElement(
      {
        id: 'btn-submit',
        targetParentId: 'card-form',
        filePath
      },
      dir
    )
    assert.equal(moveRes.success, true)

    const updatedRaw = await readFile(filePath, 'utf8')
    const updated = JSON.parse(updatedRaw)
    const card = updated.children[0].children.find((c: any) => c.id === 'card-form')
    assert.equal(card.children.some((c: any) => c.id === 'btn-submit'), true)
  })
})

test('MCP: JSON-RPC request dispatcher handles tools/call seamlessly', async () => {
  await withTempPenFile(async (filePath, dir) => {
    const rpcRes = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 42,
        method: 'tools/call',
        params: {
          name: 'patch_node',
          arguments: {
            id: 'heading',
            patch: { content: 'Welcome Back!' },
            filePath
          }
        }
      },
      dir
    )

    assert.equal(rpcRes.isError, false)
    const content = JSON.parse(rpcRes.content[0].text)
    assert.equal(content.success, true)

    const updatedRaw = await readFile(filePath, 'utf8')
    assert.equal(updatedRaw.includes('Welcome Back!'), true)
  })
})
