import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/actionbar.ts', import.meta.url), 'utf8')
const file = ts.createSourceFile('actionbar.ts', source, ts.ScriptTarget.Latest, true)
const declaration = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'positionLaunchMenu')
const script = ts.transpile(declaration.getText(), { target: ts.ScriptTarget.ES2022 })

function fixture(anchor, size, width = 1024, height = 700, dir = 'ltr') {
  const menu = { style: {}, open: true, matches() { return this.open }, getBoundingClientRect: () => size }
  const trigger = { getBoundingClientRect: () => anchor }
  const context = {
    el: id => id === 'launch-menu' ? menu : trigger,
    window: { innerWidth: width, innerHeight: height },
    document: { documentElement: { dir } },
  }
  runInNewContext(script + '\npositionLaunchMenu()', context)
  return menu
}

test('launch menu opens above its arrow and stays inside the window', () => {
  const menu = fixture({ left: 460, right: 500, top: 613, bottom: 661 }, { width: 264, height: 212 })
  assert.equal(menu.style.left, '460px')
  assert.equal(menu.style.top, '395px')
  const edge = fixture({ left: 950, right: 990, top: 613, bottom: 661 }, { width: 264, height: 212 })
  assert.equal(edge.style.left, '748px')
  const rtl = fixture({ left: 460, right: 500, top: 613, bottom: 661 }, { width: 264, height: 212 }, 1024, 700, 'rtl')
  assert.equal(rtl.style.left, '236px')
})

test('launch menu uses space below when the trigger is near the top', () => {
  const menu = fixture({ left: 30, right: 70, top: 20, bottom: 68 }, { width: 264, height: 212 })
  assert.equal(menu.style.top, '74px')
})
