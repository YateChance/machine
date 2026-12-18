const closed = { leftDoor: 0, rightDoor: 0, freezerDrawer: 0, crankAngle: 1.22 }
const hidden = (...ids) => ids.map(id => ['setHidden', id, true])
const compose = (...commands) => ({ commands })
const explosion = factor => compose(['setExplode', factor], ['preview', { azimuth: -35, elevation: 21, height: 3840, target: [0, 785, 105] }])
const section = { enabled: true, axis: 'X', offset_mm: -82, excludeFasteners: true }
export const shots = [
  ['01-hero', compose(['preview', { azimuth: -30, elevation: 16, height: 2290, target: [0, 817, 97] }, { leftDoor: 1, rightDoor: .02, freezerDrawer: .77 }])],
  ['02-thermal-loop', compose(['setStripShell', true], ['preview', { azimuth: 148, elevation: 14, height: 2240, target: [0, 851, 0] }, closed], ...hidden('comp.cap', 'comp.bezel'))],
  ['03-mullion-and-drawer', { panels: [
    { rect: [0, 0, 724, 720], input: { leftDoor: 1, rightDoor: 1, freezerDrawer: 1 }, azimuth: -9, elevation: 16, ground: true },
    { rect: [724, 0, 556, 360], system: 'french_doors', input: { leftDoor: .019, rightDoor: .62 }, azimuth: 36, elevation: 27, center: [-14, 1721, 308], span: 92,
      instances: ['mullion.panel', 'mullion.track', 'mullion.follower', 'mullion.spring1', 'mullion.hinge1', 'mullion.heater'] },
    { rect: [724, 360, 556, 360], system: 'freezer_drawer', input: { freezerDrawer: 1 }, azimuth: -63, elevation: 19, center: [-381, 234, 290], span: 293,
      excludeInstances: ['drawer.basket', 'drawer.tray', 'drawer.partition'] }
  ] }],
  ['04-compressor-cutaway', compose(['setInspectionWindow', false], ['preview', { azimuth: 169, elevation: 11, height: 521, target: [0, 167, -193] }, closed], ...hidden('case.service', 'comp.cap', 'comp.bezel', 'ecu.cover'))],
  ['05-explode-35', explosion(.35)], ['06-explode-65', explosion(.65)], ['07-explode-100', explosion(1)],
  ['08-compressor-exploded', { system: 'compressor_bay', azimuth: 143, elevation: 20, explode: 1 }],
  ['09-evaporator-exploded', { system: 'evaporators_piping', panels: [
    { rect: [0, 0, 645, 720], azimuth: -49, elevation: 19, explode: 1 },
    { rect: [645, 0, 635, 360], azimuth: -23, elevation: 12, center: [-28, 1384, -228], span: 366, excludeInstances: ['fresh.tower'] },
    { rect: [645, 360, 635, 360], azimuth: 22, elevation: 23, center: [-34, 479, -225], span: 468, excludeInstances: ['frozen.tower'] }
  ] }],
  ['10-hinges-exploded', { system: 'french_doors', explode: 1, panels: [
    { rect: [0, 0, 794, 720], azimuth: 47, elevation: 21 },
    { rect: [794, 0, 486, 720], azimuth: -38, elevation: 26, instances: ['L.Top.arm', 'L.Top.bush', 'L.Top.pin', 'L.Top.cam', 'L.Top.washer', 'L.Top.bolt0', 'L.Top.bolt1', 'L.Top.cover', 'L.Top.link'] }
  ] }],
  ['11-rails-and-ice-exploded', { panels: [
    { rect: [0, 0, 750, 720], system: 'freezer_drawer', azimuth: -49, elevation: 28, explode: 1 },
    { rect: [750, 0, 530, 720], system: 'ice_water_system', azimuth: -31, elevation: 14, explode: 1 }
  ] }],
  ['12-workbench', compose(['setLabView', false, false], ['selectPart', 'L.handle'])],
  ['13-section', compose(['setSection', section], ['preview', { azimuth: -53, elevation: 12, target: [0, 825, 65], height: 2160 }, { ...closed, rightDoor: .71, freezerDrawer: .38 }])],
  ['14-orthographic', compose(['setLabView', false, false], ['setInspectionWindow', false], ['preview', {}, { leftDoor: .65, rightDoor: .88, freezerDrawer: .53 }], ['setMode', 'quad'])]
]
