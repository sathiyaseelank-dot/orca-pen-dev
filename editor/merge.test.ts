import { assert, test } from 'orca/testing'
import {
  mergePreservingExistingScreens,
  buildDocumentOutline,
  type PenDocument
} from './pen-model'

test('updating an element inside Login Screen preserves all other elements and the screen', () => {
  const currentDoc: PenDocument = {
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
          { id: 'title-1', type: 'text', name: 'Welcome', content: 'Welcome Back' },
          { id: 'input-email', type: 'rectangle', name: 'Email Input', width: 300, height: 48 },
          { id: 'btn-submit', type: 'rectangle', name: 'Submit Button', width: 300, height: 48 }
        ]
      }
    ]
  }

  // Agent emits an updated Submit Button with new styling
  const incomingDoc: PenDocument = {
    version: '2.25',
    children: [
      {
        id: 'btn-submit',
        type: 'rectangle',
        name: 'Submit Button',
        width: 320,
        height: 52,
        fill: '#4f46e5'
      }
    ]
  }

  const merged = mergePreservingExistingScreens(currentDoc, incomingDoc)
  assert.equal(merged.children.length, 1)
  const loginScreen = merged.children[0]
  assert.equal(loginScreen.id, 'screen-login')
  assert.equal(loginScreen.name, 'Login Screen')
  assert.equal(loginScreen.children?.length, 3)

  const updatedBtn = loginScreen.children?.find((c) => c.id === 'btn-submit')
  assert.equal(updatedBtn?.fill, '#4f46e5')
  assert.equal(updatedBtn?.width, 320)

  // Title and Email input are untouched
  assert.equal(loginScreen.children?.some((c) => c.id === 'title-1'), true)
  assert.equal(loginScreen.children?.some((c) => c.id === 'input-email'), true)
})

test('adding a new element without top-level frame inserts it into Login Screen', () => {
  const currentDoc: PenDocument = {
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
          { id: 'title-1', type: 'text', name: 'Welcome', content: 'Welcome' },
          { id: 'btn-login', type: 'rectangle', name: 'Login Button' }
        ]
      }
    ]
  }

  // Agent emits only the new "Forgot Password" button without the screen frame wrapper
  const incomingDoc: PenDocument = {
    version: '2.25',
    children: [
      {
        id: 'btn-forgot',
        type: 'text',
        name: 'Forgot Password',
        content: 'Forgot Password?'
      }
    ]
  }

  const merged = mergePreservingExistingScreens(currentDoc, incomingDoc)
  assert.equal(merged.children.length, 1)
  const loginScreen = merged.children[0]
  assert.equal(loginScreen.id, 'screen-login')
  assert.equal(loginScreen.children?.length, 3)
  assert.equal(loginScreen.children?.some((c) => c.id === 'btn-forgot'), true)
})

test('adding a new screen preserves Login Screen alongside the new screen', () => {
  const currentDoc: PenDocument = {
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
        children: [{ id: 'title-1', type: 'text', name: 'Welcome' }]
      }
    ]
  }

  // Agent emits only the new Signup Screen, omitting Login Screen
  const incomingDoc: PenDocument = {
    version: '2.25',
    children: [
      {
        id: 'screen-signup',
        type: 'frame',
        name: 'Signup Screen',
        width: 390,
        height: 844,
        children: [{ id: 'title-2', type: 'text', name: 'Create Account' }]
      }
    ]
  }

  const merged = mergePreservingExistingScreens(currentDoc, incomingDoc)
  assert.equal(merged.children.length, 2)
  assert.equal(merged.children[0].id, 'screen-login')
  assert.equal(merged.children[1].id, 'screen-signup')
  // Automatically placed to the right of Login Screen
  assert.equal(merged.children[1].x, 390 + 40)
})

test('selected container targeting inserts inside parent of selected node', () => {
  const currentDoc: PenDocument = {
    version: '2.25',
    children: [
      {
        id: 'screen-login',
        type: 'frame',
        name: 'Login Screen',
        children: [
          {
            id: 'card-form',
            type: 'frame',
            name: 'Form Card',
            children: [{ id: 'input-email', type: 'rectangle', name: 'Email' }]
          }
        ]
      }
    ]
  }

  // User has 'input-email' selected when asking to add password input
  const incomingDoc: PenDocument = {
    version: '2.25',
    children: [{ id: 'input-password', type: 'rectangle', name: 'Password' }]
  }

  const merged = mergePreservingExistingScreens(currentDoc, incomingDoc, 'input-email')
  const card = merged.children[0].children?.[0]
  assert.equal(card?.id, 'card-form')
  assert.equal(card?.children?.length, 2)
  assert.equal(card?.children?.[1].id, 'input-password')
})

test('buildDocumentOutline generates clean and concise hierarchy', () => {
  const doc: PenDocument = {
    version: '2.25',
    children: [
      {
        id: 'screen-login',
        type: 'frame',
        name: 'Login Screen',
        width: 390,
        height: 844,
        children: [
          { id: 'title', type: 'text', name: 'Title', content: 'Sign In' },
          { id: 'btn', type: 'rectangle', name: 'Button', width: 200, height: 44 }
        ]
      }
    ]
  }

  const outline = buildDocumentOutline(doc)
  assert.equal(outline.includes('- [frame] id="screen-login" "Login Screen" (390x844)'), true)
  assert.equal(outline.includes('  - [text] id="title" "Title"'), true)
  assert.equal(outline.includes('  - [rectangle] id="btn" "Button" (200x44)'), true)
})
