import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { launcherScript, modules, statements } from './launcher-source.mjs'
import { defaultUpscalerMode, launchFields, outputSize, segmentedTitleControls } from '../src/controls.ts'

const source = modules.find(m => m.fileName === 'graphics-presets.ts')
const names = ['runtimeInstallStatus', 'runtimePercent', 'drawRuntimeProgress', 'frameGenProvider', 'warnNeuralRendering', 'launchHook', 'selectedLaunchHook', 'unlockerRelevant', 'selectedFrameGenProvider', 'neuralRenderingWarning', 'settingValue', 'dlssFgStackState', 'renderPresetRow', 'graphicsSummary',
  'applySetupFix', 'recommendedPreset', 'frameGenerationOptions', 'frameGeneratorNotes', 'selectedRuntimes', 'runtimePlan', 'vendor', 'isTitleModified',
  'renderConsoleProfileControl', 'renderChoices', 'renderSegmentedHtml', 'renderLaunchFieldRow', 'fields',
  'displayChoice', 'renderPlayProfiles', 'renderDlssRuntimeCallouts', 'defaultResolutionLabel', 'formatChoiceLabel']
const nodes = [
  ...source.statements.filter(node => !ts.isImportDeclaration(node)),
  ...statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text) ||
    ts.isVariableStatement(node) && node.declarationList.declarations[0].name.getText() === 'TITLE_CASE'),
]
const script = launcherScript(nodes.map(node => node.getText().replace(/^export /, '')).join('\n'))
const title = readFileSync(new URL('../../crates/larp-game/src/settings.rs', import.meta.url), 'utf8')
const advanced = [...title.matchAll(/untested\("([^"]+)".*/g)]
const t = (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => args[i])

function fixture(arch = 'ampere') {
  const app = {
    config: { activeProfile: 'Default', profiles: {}, launch: { console: 'series-s', resolution: 'default',
      useMfgUnlocker: false, dlssInt8: 'off' }, paths: { dataDir: 'data', larpExe: 'test' } },
    settingsLoaded: true, hardwarePending: false, hardware: { arch, vramBytes: 12 * 2 ** 30, displayWidth: 1920, displayHeight: 1080 },
    definitions: new Map(advanced.map(([, key]) => [key, { key, advanced: true }])),
    values: { frame_rate: '40', motion_blur: 'on', depth_of_field: 'off', hdr: 'on', gamma: '10', panel_scale: '75%' },
    hdrSliderFields: [], writes: [], pendingSettingWrites: {}, packages: [], runtimesChecked: true,
    t, tx: t, listSeparator: () => ', ', esc: String, icons: {}, launchFields, consoleField: launchFields.find(f => f.key === 'console'),
    isLaunchModified: () => false, defaultUpscalerMode, outputSize, segmentedTitleControls,
    isNvidiaGpu: () => arch !== 'rdna3', isBusyProcess: () => false, getFieldDimState: () => ({ disabled: false }),
    renderFitHint: () => '', renderResolutionSelectHtml: () => app.defaultResolutionLabel(),
    renderProfileSelect: () => '<select>',
    forkDefaultProfile() { app.config.activeProfile = 'Mine' },
    refreshSettingsViewPreservingFocus() {}, saveConfig: async () => {},
    flushSettingWrites() { app.writes.push(app.pendingSettingWrites); app.pendingSettingWrites = {} },
  }
  runInNewContext(script, app)
  return app
}

test('Graphics tiers preserve both console profiles and personal choices on both vendors', () => {
  for (const arch of ['blackwell', 'rdna3']) {
    for (const console of ['series-s', 'series-x']) {
      const app = fixture(arch)
      app.applyConsoleProfile(console)
      for (const id of ['max-fps', 'performance', 'balanced', 'quality']) {
        app.applyGraphicsPreset(id)
        assert.equal(app.activeConsoleProfile(), console)
        assert.equal(app.graphicsPresets().find(app.matchesPreset).id, id)
        assert.equal(app.values.hdr, 'on')
        assert.equal(app.config.launch.resolution, 'default')
      }
    }
  }
})

test('Series S and X switches and Undo only change the console, preserving custom detail, RR and Reflex', () => {
  const app = fixture()
  Object.assign(app.values, {
    bvh_quality: 'high', tree_tessellation_enabled: 'on', ray_reconstruction: 'on', reflex: 'boost',
  })
  const values = { ...app.values }
  const launch = { ...app.config.launch }
  for (const console of ['series-x', 'series-s']) {
    app.applyConsoleProfile(console)
    assert.deepEqual(app.config.launch, { ...launch, console })
    assert.deepEqual(app.values, values)
  }
  app.values.reflex = 'off'
  app.undoGraphicsPreset()
  assert.equal(app.activeConsoleProfile(), 'series-x')
  assert.deepEqual(app.values, { ...values, reflex: 'off' })
  assert.equal(app.writes.length, 0)
})

test('Radeon treats imported DLSS generation as Auto, limits it to 2× and keeps the saved preference for Undo', () => {
  const app = fixture('rdna3')
  app.hardware.vendorId = 0x1002
  app.packages = ['fsr', 'streamline', 'mfg'].map(id => ({ id, status: 'Missing' }))
  Object.assign(app.values, { frame_generator: 'dlss', frame_generation: '4x', upscaler: 'off' })
  assert.equal(app.settingValue('frame_generator'), 'default')
  assert.equal(app.isTitleModified('frame_generator'), true)
  const options = app.frameGenerationOptions()
  assert.deepEqual(options.filter(o => o.disabled).map(o => o.value), ['3x', '4x'])
  const render = (key, choices) => app.renderSegmentedHtml('setting', key, app.settingValue(key), choices)
  assert.match(render('frame_generation', options), /data-seg-value="2x"\s+aria-checked="true"/)
  assert.match(render('frame_generator', segmentedTitleControls.frame_generator), /data-seg-value="default"\s+aria-checked="true"/)
  assert.deepEqual(Array.from(app.selectedRuntimes().recommended, pkg => pkg.id), ['fsr'])
  assert.match(app.frameGeneratorNotes('frame_generator').info[0], /FSR Frame Generation supports 2× only/)
  assert.equal(app.selectedFrameGenProvider(), 'none')
  app.applyGraphicsPreset('balanced')
  app.undoGraphicsPreset()
  assert.equal(app.values.frame_generator, 'dlss')
  assert.equal(app.values.frame_generation, '4x')
})

test('Recommended settings switch to Series S and preserve custom detail', async () => {
  const app = fixture()
  app.tab = 'System'
  app.setupResults = {}
  app.renderPane = () => {}
  app.clearTrimUndo = () => {}
  app.applyConsoleProfile('series-x')
  Object.assign(app.values, { bvh_quality: 'high', ray_reconstruction: 'on', reflex: 'boost' })
  app.hardware.vramBytes = 8 * 2 ** 30
  assert.equal(await app.applySetupFix('preset'), true)
  assert.equal(app.activeConsoleProfile(), 'series-s')
  assert.equal(app.settingValue('bvh_quality'), 'high')
  assert.equal(app.settingValue('ray_reconstruction'), 'on')
  assert.equal(app.settingValue('reflex'), 'boost')
})

test('smart 2x requires verified runtimes for older RTX, respects Linux pins and never unlocks Blackwell or AMD', () => {
  for (const arch of ['turing', 'ampere', 'ada', 'blackwell', 'rdna3']) {
    const app = fixture(arch)
    for (const status of ['Missing', 'Verified']) {
      app.packages = [{ id: 'streamline', status: 'Verified' }, { id: 'mfg', status }]
      const fg = app.smartFrameGeneration()
      const unlock = status === 'Verified' && ['turing', 'ampere'].includes(arch)
      assert.equal(fg.launch.useMfgUnlocker, unlock)
      assert.equal(fg.settings.frame_generator, unlock || ['ada', 'blackwell'].includes(arch) ? 'dlss' : 'fsr')
    }
    const off = app.smartFrameGeneration(false)
    assert.ok(!('useMfgUnlocker' in off.launch), 'turning frame generation off keeps the unlocker ready for F10')
    assert.equal(off.settings.frame_generation, 'default')
    app.config.linux = { pins: { upscaler: 'fsr', upscaler_mode: 'balanced', frame_generation: 'off' } }
    app.applyGraphicsPreset('quality')
    for (const key of Object.keys(app.config.linux.pins)) assert.ok(!(key in app.writes[0]))
    assert.equal(app.config.launch.useMfgUnlocker, false)
    assert.equal(app.graphicsPresets().find(app.matchesPreset).id, 'quality')
    assert.match(app.graphicsSummary(), /FSR Balanced.*1920×1080/)
  }
})

test('smart presets use Streamline and preserve neural rendering when choosing 2x', () => {
  for (const arch of ['turing', 'ampere', 'ada', 'blackwell', 'rdna3', 'unknown']) {
    const app = fixture(arch)
    app.values.neural_rendering = 'on'
    app.config.launch.useMfgUnlocker = true
    app.packages = [{ id: 'mfg', status: 'Verified' }]
    for (const mode of ['off', 'm-int8', 'auto-performance']) {
      app.config.launch.dlssInt8 = mode
      app.packages = app.packages.filter(pkg => pkg.id !== 'streamline')
      assert.equal(app.smartFrameGeneration().settings.frame_generator, 'fsr')
      app.packages.push({ id: 'streamline', status: 'Verified' })
      const native = ['ada', 'blackwell'].includes(arch)
      const int8 = ['turing', 'ampere'].includes(arch) && mode !== 'off'
      const fg = app.smartFrameGeneration()
      assert.equal(fg.settings.frame_generator, native || int8 ? 'dlss' : 'fsr', arch + mode)
      assert.equal(fg.settings.frame_generation, '2x')
      assert.equal(fg.launch.useMfgUnlocker, false)
      app.applyGraphicsPreset('balanced')
      assert.equal(app.config.launch.useMfgUnlocker, false)
      assert.equal(app.values.neural_rendering, 'on')
      assert.doesNotMatch(app.neuralRenderingWarning(), /openNR/)
    }
  }
})

test('Play warns about a manual DLSS conflict before launch and clears it at native 2x', () => {
  const app = fixture('ada')
  Object.assign(app.values, { neural_rendering: 'on', frame_generation: '3x' })
  assert.match(app.neuralRenderingWarning(), /role="note".*openNR.*GPU hang/s)
  app.values.frame_generation = '2x'
  app.config.launch.useMfgUnlocker = true
  assert.doesNotMatch(app.neuralRenderingWarning(), /openNR/)
})

test('Graphics shows only Series S and X and reflects the saved console', () => {
  const app = fixture()
  for (const console of ['series-s', 'series-x']) {
    app.applyConsoleProfile(console)
    const html = app.renderConsoleProfileControl()
    assert.deepEqual([...html.matchAll(/data-seg-value="([^"]+)"/g)].map(m => m[1]), ['series-s', 'series-x'])
    assert.match(html, new RegExp('data-seg-value="' + console + '"\\s+aria-checked="true"'))
  }
  app.applyConsoleProfile('ps5-pro')
  assert.equal(app.activeConsoleProfile(), 'series-x')
})

test('Console switch and Undo preserve quality and independent frame generation', () => {
  const app = fixture()
  app.applyGraphicsPreset('quality')
  app.applyConsoleProfile('series-x')
  app.values.frame_generation = 'off'
  app.undoGraphicsPreset()
  assert.equal(app.activeConsoleProfile(), 'series-s')
  assert.equal(app.values.frame_generation, 'off')
  assert.equal(app.graphicsPresets().find(app.matchesPreset).id, 'quality')
})

test('INT8 install is offered once when DLSS uses it for both upscaling and frame generation', () => {
  const app = fixture('ampere')
  app.config.launch.dlssInt8 = 'auto-precision'
  app.packages = [{ id: 'dlss-int8', status: 'Missing' }]
  assert.match(app.renderDlssRuntimeCallouts(), /data-runtime="dlss-int8"/)
  app.values.frame_generation = '2x'
  assert.equal(app.renderDlssRuntimeCallouts(), '')
  assert.ok(app.dlssFgStackState().missingIds.includes('dlss-int8'))
  app.values.frame_generator = 'fsr'
  assert.match(app.renderDlssRuntimeCallouts(), /data-runtime="dlss-int8"/)
})

test('experimental reset clears custom controls and targeted runtime installs track the GPU', () => {
  for (const arch of ['blackwell', 'ada']) {
    const app = fixture(arch)
    app.values.bvh_quality = 'ultra'
    app.values.lod_scale = '2'
    assert.equal(app.experimentalOverrides().length, 2)
    app.resetExperimental()
    assert.equal(app.settingValue('bvh_quality'), 'default')
    app.values.neural_rendering = 'on'
    app.values.frame_warp = 'on'
    app.packages = ['dlss-nr', 'dlss-nr-compat', 'dlss-latewarp'].map(id => ({ id, status: 'Missing' }))
    const html = app.renderDlssRuntimeCallouts()
    assert.match(html, /Install Neural Rendering/)
    assert.doesNotMatch(html, /DLSS 5/)
    assert.ok(html.includes('data-runtime="' + (arch === 'blackwell' ? 'dlss-nr' : 'dlss-nr-compat') + '"'))
    assert.equal(html.match(/data-runtime=/g).length, 2)
    assert.match(html, /data-runtime="dlss-latewarp"/)
    for (const pkg of app.packages) pkg.status = 'Verified'
    assert.equal(app.renderDlssRuntimeCallouts(), '')
  }
})

test('Graphics distinguishes queued, installing and manual DLSS and updates only the progress text', () => {
  const s = fixture()
  s.tab = 'Settings'
  s.packages = [{ id: 'dlss', status: 'Missing' }]
  s.runtimeAuto = { manages: () => true, queuedIds: [] }
  assert.equal(s.renderDlssRuntimeCallouts(), '')
  s.runtimeAuto.queuedIds.push('dlss')
  s.runtimeProgress = { id: 'sdl', bytes: 4, total: 5 }
  assert.match(s.renderDlssRuntimeCallouts(), /Installing DLSS…/)
  assert.doesNotMatch(s.renderDlssRuntimeCallouts(), /button|80%/)
  s.runtimeProgress = { id: 'dlss', bytes: 52, total: 100 }
  assert.match(s.renderDlssRuntimeCallouts(), /data-runtime-percent="dlss">52%/)
  const slot = { dataset: { runtimePercent: 'dlss' } }
  s.document = { querySelectorAll: () => [slot] }
  s.runtimeProgress.bytes = 73
  s.drawRuntimeProgress()
  assert.equal(slot.textContent, '73%')
  s.runtimeProgress = undefined
  s.runtimeAuto = { manages: () => false, queuedIds: [] }
  assert.match(s.renderDlssRuntimeCallouts(), /data-runtime="dlss"/)
})
