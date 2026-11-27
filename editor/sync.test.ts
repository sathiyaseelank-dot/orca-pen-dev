import { assert, mockEditorHost, test } from 'orca/testing'
import { start } from './sync'

test('merges an outside write that lands while an edit waits', async () => {
  const base = JSON.stringify({
    version: '2.25',
    children: [{ id: 'a', type: 'frame', name: 'Base', x: 0, y: 0, width: 100, height: 100 }]
  })
  const theirs = JSON.stringify({
    version: '2.25',
    children: [
      { id: 'a', type: 'frame', name: 'Base', x: 0, y: 0, width: 100, height: 100 },
      { id: 'b', type: 'rectangle', name: 'Theirs', x: 120, y: 0, width: 80, height: 80 }
    ]
  })
  const mine = JSON.stringify({
    version: '2.25',
    children: [
      { id: 'a', type: 'frame', name: 'Base', x: 0, y: 0, width: 100, height: 100 },
      { id: 'c', type: 'text', name: 'Mine', x: 0, y: 120, content: 'Hello' }
    ]
  })

  const host = mockEditorHost({ text: base })
  const doc = await start()
  doc.change(mine)
  host.replace(theirs)
  await host.flush()

  const merged = JSON.parse(host.text) as { children: Array<{ id: string }> }
  const ids = merged.children.map((n) => n.id)
  assert.equal(ids.includes('a'), true)
  assert.equal(ids.includes('b'), true)
  assert.equal(ids.includes('c'), true)
  doc.dispose()
  host.dispose()
})
