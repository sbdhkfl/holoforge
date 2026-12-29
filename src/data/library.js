/**
 * HOLOFORGE — Real-world part library.
 *
 * CATALOG: multi-part real-world models assembled from parametric primitives.
 * Each builder returns an array of part specs (shape, params, material, color, pos, rot, scale).
 * Coordinates: 1 unit = 1 metre, Y up, objects sit on the ground plane (y = 0).
 */

const PI = Math.PI;
const rad = (d) => (d * Math.PI) / 180;

const P = {
  // helpers to keep builders terse
  box: (w, h, d, pos = [0, 0, 0], material = 'plastic', color, rot = [0, 0, 0], name = 'Block') =>
    ({ shape: 'box', params: { w, h, d }, pos, rot, material, color, name }),
  rbox: (w, h, d, r, pos = [0, 0, 0], material = 'plastic', color, rot = [0, 0, 0], name = 'Block') =>
    ({ shape: 'roundedBox', params: { w, h, d, r }, pos, rot, material, color, name }),
  cyl: (r, h, pos = [0, 0, 0], material = 'steel', color, rot = [0, 0, 0], name = 'Cylinder', segs = 40) =>
    ({ shape: 'cylinder', params: { r, h, segs }, pos, rot, material, color, name }),
  cone: (r, h, pos = [0, 0, 0], material = 'plastic', color, rot = [0, 0, 0], name = 'Cone') =>
    ({ shape: 'cone', params: { r, h }, pos, rot, material, color, name }),
  sph: (r, pos = [0, 0, 0], material = 'plastic', color, rot = [0, 0, 0], name = 'Sphere', scale) =>
    ({ shape: 'sphere', params: { r }, pos, rot, material, color, name, ...(scale ? { scale } : {}) }),
  tor: (r, t, pos = [0, 0, 0], material = 'steel', color, rot = [0, 0, 0], name = 'Ring') =>
    ({ shape: 'torus', params: { r, t }, pos, rot, material, color, name }),
  cap: (r, len, pos = [0, 0, 0], material = 'plastic', color, rot = [0, 0, 0], name = 'Capsule') =>
    ({ shape: 'capsule', params: { r, len }, pos, rot, material, color, name }),
  pipe: (ro, ri, h, pos = [0, 0, 0], material = 'steel', color, rot = [0, 0, 0], name = 'Pipe') =>
    ({ shape: 'pipe', params: { ro, ri, h }, pos, rot, material, color, name }),
  prism: (r, sides, depth, pos = [0, 0, 0], material = 'steel', color, rot = [0, 0, 0], name = 'Prism') =>
    ({ shape: 'prism', params: { r, sides, depth }, pos, rot, material, color, name }),
  gear: (ro, teeth, depth, pos = [0, 0, 0], material = 'steel', color, rot = [0, 0, 0], name = 'Gear') =>
    ({ shape: 'gear', params: { ro, teeth, depth }, pos, rot, material, color, name }),
  star: (r, points, depth, pos = [0, 0, 0], material = 'gold', color, rot = [0, 0, 0], name = 'Star') =>
    ({ shape: 'star', params: { r, points, depth }, pos, rot, material, color, name }),
  spring: (r, wire, turns, len, pos = [0, 0, 0], material = 'steel', color, rot = [0, 0, 0], name = 'Spring') =>
    ({ shape: 'spring', params: { r, wire, turns, len }, pos, rot, material, color, name }),
  wedge: (w, h, d, pos = [0, 0, 0], material = 'plastic', color, rot = [0, 0, 0], name = 'Wedge') =>
    ({ shape: 'wedge', params: { w, h, d }, pos, rot, material, color, name }),
  text: (text, size, depth, pos = [0, 0, 0], material = 'emissive', color, rot = [0, 0, 0], name) =>
    ({ shape: 'text', params: { text, size, depth }, pos, rot, material, color, name: name || `Text “${text}”` }),
};

/* ================================================================== */
/* Real-world multi-part assemblies                                    */
/* ================================================================== */

const BUILDERS = {
  /* ---------------- Vehicles ---------------- */
  car: () => {
    const body = '#d6452f', dark = '#1b2026', glass = 'glass', tyre = 'rubber';
    const parts = [
      P.rbox(1.9, 0.5, 0.82, 0.12, [0, 0.42, 0], 'plastic', body, [0, 0, 0], 'Lower body'),
      P.rbox(1.75, 0.34, 0.74, 0.1, [0, 0.8, 0], 'plastic', body, [0, 0, 0], 'Upper body'),
      P.rbox(1.05, 0.42, 0.7, 0.1, [-0.1, 1.12, 0], 'plastic', body, [0, 0, 0], 'Cabin'),
      P.rbox(0.95, 0.3, 0.6, 0.06, [-0.1, 1.12, 0.1], glass, '#9fe6ff', [0, 0, 0], 'Windows'),
      P.box(0.06, 0.16, 0.76, [0.94, 0.48, 0], 'steel', '#c0c8d0', [0, 0, 0], 'Front bumper'),
      P.box(0.06, 0.16, 0.76, [-0.94, 0.48, 0], 'steel', '#c0c8d0', [0, 0, 0], 'Rear bumper'),
      P.box(0.04, 0.1, 0.18, [0.96, 0.62, 0.26], 'emissive', '#fff2c2', [0, 0, 0], 'Headlight L'),
      P.box(0.04, 0.1, 0.18, [0.96, 0.62, -0.26], 'emissive', '#fff2c2', [0, 0, 0], 'Headlight R'),
      P.box(0.04, 0.09, 0.16, [-0.96, 0.62, 0.26], 'emissive', '#ff3344', [0, 0, 0], 'Tail light L'),
      P.box(0.04, 0.09, 0.16, [-0.96, 0.62, -0.26], 'emissive', '#ff3344', [0, 0, 0], 'Tail light R'),
      P.box(1.2, 0.08, 1.8, [0, 0.24, 0], 'rubber', dark, [0, 0, 0], 'Chassis'),
    ];
    for (const [x, z, n] of [[0.62, 0.44, 'FL'], [0.62, -0.44, 'FR'], [-0.62, 0.44, 'RL'], [-0.62, -0.44, 'RR']]) {
      parts.push(P.cyl(0.3, 0.2, [x, 0.3, z], tyre, '#15181c', [PI / 2, 0, 0], `Tyre ${n}`));
      parts.push(P.cyl(0.17, 0.22, [x, 0.3, z], 'chrome', '#dfe6ea', [PI / 2, 0, 0], `Rim ${n}`));
    }
    return parts;
  },

  bicycle: () => {
    const parts = [];
    const frame = '#20b7c9', tyre = 'rubber';
    for (const [x, n] of [[-0.52, 'Rear'], [0.52, 'Front']]) {
      parts.push(P.tor(0.33, 0.035, [x, 0.36, 0], tyre, '#171b20', [0, 0, 0], `${n} tyre`));
      parts.push(P.tor(0.29, 0.012, [x, 0.36, 0], 'chrome', '#dfe6ea', [0, 0, 0], `${n} rim`));
      for (let i = 0; i < 6; i++) parts.push(P.cyl(0.004, 0.56, [x, 0.36, 0], 'chrome', '#c8d2da', [0, 0, (i * PI) / 6], `${n} spoke`));
      parts.push(P.cyl(0.03, 0.09, [x, 0.36, 0], 'steel', '#9aa5ae', [PI / 2, 0, 0], `${n} hub`));
    }
    parts.push(P.cyl(0.018, 0.62, [-0.12, 0.6, 0], 'plastic', frame, [0, 0, rad(-22)], 'Seat tube'));
    parts.push(P.cyl(0.018, 0.58, [0.2, 0.6, 0], 'plastic', frame, [0, 0, rad(32)], 'Down tube'));
    parts.push(P.cyl(0.018, 0.58, [0.04, 0.82, 0], 'plastic', frame, [0, 0, rad(82)], 'Top tube'));
    parts.push(P.cyl(0.016, 0.4, [-0.43, 0.56, 0], 'plastic', frame, [0, 0, rad(48)], 'Seat stay'));
    parts.push(P.cyl(0.016, 0.4, [-0.31, 0.36, 0], 'plastic', frame, [0, 0, rad(-80)], 'Chain stay'));
    parts.push(P.cyl(0.02, 0.44, [0.4, 0.72, 0], 'plastic', frame, [0, 0, rad(-14)], 'Head tube / fork'));
    parts.push(P.cyl(0.014, 0.36, [0.44, 0.98, 0], 'chrome', '#c8d2da', [0, 0, rad(-14)], 'Handlebar stem'));
    parts.push(P.cyl(0.014, 0.44, [0.48, 1.06, 0], 'rubber', '#1b1f24', [PI / 2, 0, 0], 'Handlebar'));
    parts.push(P.rbox(0.24, 0.05, 0.13, 0.02, [-0.24, 0.94, 0], 'rubber', '#16191d', [0, 0, 0], 'Saddle'));
    parts.push(P.cyl(0.085, 0.015, [-0.02, 0.36, 0.05], 'steel', '#b8c2cc', [PI / 2, 0, 0], 'Chainring'));
    parts.push(P.cyl(0.012, 0.16, [-0.02, 0.36, 0.08], 'steel', '#b8c2cc', [PI / 2, 0, 0], 'Crank axle'));
    parts.push(P.box(0.03, 0.02, 0.11, [0.03, 0.42, 0.1], 'plastic', '#22262b', [0, 0, 0], 'Pedal R'));
    parts.push(P.box(0.03, 0.02, 0.11, [-0.07, 0.3, -0.1], 'plastic', '#22262b', [0, 0, 0], 'Pedal L'));
    return parts;
  },

  rocket: () => {
    const white = '#eef1f4', red = '#d6452f', dark = '#22262c';
    return [
      P.cyl(0.42, 2.4, [0, 1.4, 0], 'ceramic', white, [0, 0, 0], 'Core stage'),
      P.cone(0.42, 0.9, [0, 3.05, 0], 'ceramic', red, [0, 0, 0], 'Nose cone'),
      P.cyl(0.43, 0.16, [0, 2.2, 0], 'plastic', red, [0, 0, 0], 'Band upper'),
      P.cyl(0.43, 0.1, [0, 0.9, 0], 'plastic', dark, [0, 0, 0], 'Band lower'),
      P.cyl(0.32, 0.06, [0, 2.62, 0], 'emissive', '#3ee8ff', [0, 0, 0], 'Porthole'),
      P.cyl(0.28, 0.5, [0, 0.05, 0], 'steel', '#6f7780', [0, 0, 0], 'Engine bell'),
      P.cyl(0.22, 0.22, [0, -0.28, 0], 'steel', '#3c434a', [0, 0, 0], 'Nozzle'),
      P.cone(0.1, 0.4, [0, -0.58, 0], 'emissive', '#ffb547', [PI, 0, 0], 'Exhaust flame'),
      P.wedge(0.5, 0.7, 0.04, [0.42, 0.42, 0], 'plastic', red, [0, 0, 0], 'Fin R'),
      P.wedge(0.5, 0.7, 0.04, [-0.42, 0.42, 0], 'plastic', red, [0, PI, 0], 'Fin L'),
      P.wedge(0.5, 0.7, 0.04, [0, 0.42, 0.42], 'plastic', red, [0, PI / 2, 0], 'Fin F'),
      P.wedge(0.5, 0.7, 0.04, [0, 0.42, -0.42], 'plastic', red, [0, -PI / 2, 0], 'Fin B'),
      P.box(0.06, 1.4, 0.06, [0.16, 1.5, 0.16], 'aluminum', '#dfe6ea', [0, 0, 0], 'Fuel line 1'),
      P.box(0.06, 1.4, 0.06, [-0.16, 1.5, -0.16], 'aluminum', '#dfe6ea', [0, 0, 0], 'Fuel line 2'),
    ];
  },

  /* ---------------- Electronics ---------------- */
  smartphone: () => {
    const frame = '#3b4450', glass = '#0d1117';
    return [
      P.rbox(0.72, 0.012, 1.5, 0.02, [0, 0.006, 0], 'aluminum', frame, [0, 0, 0], 'Body / frame'),
      P.rbox(0.66, 0.004, 1.42, 0.015, [0, 0.013, 0], 'glass', glass, [0, 0, 0], 'Screen glass'),
      P.box(0.62, 0.002, 1.36, [0, 0.016, 0], 'emissive', '#1d6d8c', [0, 0, 0], 'Display panel'),
      P.box(0.2, 0.004, 0.06, [0, 0.018, -0.66], 'plastic', '#05070a', [0, 0, 0], 'Speaker slit'),
      P.cyl(0.025, 0.01, [0.18, 0.016, -0.68], 'chrome', '#1b2028', [0, 0, 0], 'Front camera'),
      P.box(0.05, 0.004, 0.18, [0.33, 0.012, 0.2], 'aluminum', '#cfd8e0', [0, 0, 0], 'Side button'),
      P.rbox(0.22, 0.012, 0.22, 0.03, [-0.16, 0.016, 0.52], 'aluminum', frame, [0, 0, 0], 'Camera bump'),
      P.cyl(0.045, 0.02, [-0.22, 0.026, 0.58], 'glass', '#05070a', [0, 0, 0], 'Lens wide'),
      P.cyl(0.045, 0.02, [-0.1, 0.026, 0.58], 'glass', '#05070a', [0, 0, 0], 'Lens ultra-wide'),
      P.cyl(0.03, 0.016, [-0.16, 0.026, 0.46], 'emissive', '#fff4d6', [0, 0, 0], 'Flash'),
    ];
  },

  laptop: () => {
    const alu = '#b8c2cc', dark = '#161a20';
    const keys = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) {
      keys.push(P.rbox(0.088, 0.008, 0.088, 0.008, [-0.47 + c * 0.105, 0.098, -0.36 + r * 0.105], 'plastic', dark, [0, 0, 0], `Key ${r * 10 + c + 1}`));
    }
    return [
      P.rbox(1.3, 0.05, 0.92, 0.03, [0, 0.085, 0], 'aluminum', alu, [0, 0, 0], 'Base / chassis'),
      ...keys,
      P.rbox(0.36, 0.006, 0.2, 0.012, [0, 0.092, 0.2], 'glass', '#9fb4c4', [0, 0, 0], 'Trackpad'),
      P.rbox(0.56, 0.004, 0.04, 0.01, [0, 0.02, 0.44], 'plastic', dark, [0, 0, 0], 'Vent'),
      P.rbox(1.3, 0.86, 0.035, 0.03, [0, 0.48, -0.56], 'aluminum', alu, [rad(-102), 0, 0], 'Display lid'),
      P.rbox(1.22, 0.78, 0.008, 0.01, [0, 0.478, -0.538], 'glass', '#0b1016', [rad(-102), 0, 0], 'Display glass'),
      P.rbox(1.16, 0.72, 0.004, 0.008, [0, 0.474, -0.532], 'emissive', '#1d6d8c', [rad(-102), 0, 0], 'Screen panel'),
      P.cyl(0.008, 0.04, [0.5, 0.095, -0.4], 'emissive', '#57f2a4', [0, 0, 0], 'Power LED'),
    ];
  },

  headphones: () => {
    const shell = '#e6ebf0', pad = '#1d2229';
    const arc = [];
    for (let i = 0; i <= 12; i++) {
      const a = rad(-70 + (i / 12) * 140);
      arc.push(P.rbox(0.05, 0.06, 0.07, 0.02, [Math.cos(a) * 0.56, 0.58 + Math.sin(a) * 0.56, 0], 'plastic', shell, [0, 0, -a - PI / 2], `Headband link ${i + 1}`));
    }
    return [
      ...arc,
      P.rbox(0.26, 0.05, 0.1, 0.02, [0, 1.145, 0], 'rubber', pad, [0, 0, 0], 'Head cushion'),
      ...[-0.5, 0.5].flatMap((x, i) => [
        P.cyl(0.1, 0.16, [x, 0.52, 0], 'plastic', shell, [0, 0, PI / 2], `Housing ${i ? 'R' : 'L'}`),
        P.tor(0.075, 0.05, [x * 1.16, 0.52, 0], 'rubber', pad, [0, PI / 2, 0], `Ear cushion ${i ? 'R' : 'L'}`),
        P.cyl(0.02, 0.02, [x * 1.02, 0.52, 0], 'emissive', '#3ee8ff', [0, 0, PI / 2], `Accent ring ${i ? 'R' : 'L'}`),
        P.cyl(0.02, 0.03, [x, 0.68, 0], 'chrome', '#cfd8e0', [0, 0, 0], `Hinge ${i ? 'R' : 'L'}`),
      ]),
    ];
  },

  watch: () => {
    const steel = '#b8c2cc', strap = '#22262c';
    const links = [];
    for (let i = 0; i < 7; i++) {
      const z = 0.2 + i * 0.075;
      links.push(P.rbox(0.16, 0.035, 0.06, 0.012, [0, 0.2, z], 'steel', steel, [0, 0, 0], `Strap top ${i + 1}`));
      links.push(P.rbox(0.16, 0.035, 0.06, 0.012, [0, 0.2, -z], 'steel', steel, [0, 0, 0], `Strap bottom ${i + 1}`));
    }
    return [
      P.rbox(0.34, 0.05, 0.38, 0.03, [0, 0.2, 0], 'steel', steel, [0, 0, 0], 'Case'),
      P.cyl(0.16, 0.05, [0, 0.235, 0], 'chrome', steel, [0, 0, 0], 'Bezel'),
      P.cyl(0.14, 0.012, [0, 0.262, 0], 'glass', '#0b1016', [0, 0, 0], 'Crystal'),
      P.cyl(0.11, 0.004, [0, 0.27, 0], 'emissive', '#3ee8ff', [0, 0, 0], 'Display'),
      P.box(0.006, 0.006, 0.12, [0, 0.274, 0], 'emissive', '#ffffff', [0, rad(30), 0], 'Hand minute'),
      P.box(0.008, 0.006, 0.08, [0, 0.276, 0], 'emissive', '#ffb547', [0, rad(-70), 0], 'Hand hour'),
      P.cyl(0.016, 0.03, [0, 0.279, 0], 'gold', '#ffc24a', [0, 0, 0], 'Centre pin'),
      P.cyl(0.022, 0.05, [0.185, 0.2, 0.08], 'steel', steel, [0, 0, PI / 2], 'Crown'),
      ...links,
    ];
  },

  drone: () => {
    const body = '#2b323c', accent = '#ffb547';
    const parts = [
      P.rbox(0.42, 0.1, 0.42, 0.03, [0, 0.24, 0], 'plastic', body, [0, 0, 0], 'Fuselage'),
      P.rbox(0.3, 0.06, 0.3, 0.02, [0, 0.3, 0], 'plastic', '#3a4450', [0, 0, 0], 'Battery cover'),
      P.sph(0.07, [0.15, 0.18, 0.17], 'glass', '#0b1016', [0, 0, 0], 'Gimbal camera'),
      P.cyl(0.035, 0.03, [0.15, 0.18, 0.21], 'emissive', '#3ee8ff', [PI / 2, 0, 0], 'Camera lens'),
      P.box(0.05, 0.02, 0.05, [0, 0.345, -0.1], 'emissive', '#ff4d5e', [0, 0, 0], 'Status LED'),
    ];
    const corners = [[0.34, 0.34, 45], [-0.34, 0.34, -45], [-0.34, -0.34, 45], [0.34, -0.34, -45]];
    corners.forEach(([x, z, deg], i) => {
      const a = rad(deg);
      const n = ['FL', 'FR', 'RL', 'RR'][i];
      parts.push(P.rbox(0.05, 0.045, 0.42, 0.018, [x / 2, 0.24, z / 2], 'plastic', body, [0, -a, 0], `Arm ${n}`));
      parts.push(P.cyl(0.045, 0.09, [x, 0.27, z], 'steel', '#9aa5ae', [0, 0, 0], `Motor ${n}`));
      parts.push(P.cyl(0.02, 0.04, [x, 0.33, z], 'plastic', accent, [0, 0, 0], `Prop hub ${n}`));
      parts.push(P.rbox(0.46, 0.012, 0.055, 0.02, [x, 0.345, z], 'plastic', '#d9dee3', [0, -a, 0], `Propeller ${n}`));
    });
    return parts;
  },

  camera: () => {
    const body = '#20252c', leath = '#2d333b', chrome = '#c8d2da';
    return [
      P.rbox(0.5, 0.3, 0.22, 0.035, [0, 0.2, 0], 'rubber', leath, [0, 0, 0], 'Body'),
      P.rbox(0.5, 0.03, 0.24, 0.015, [0, 0.36, 0], 'steel', chrome, [0, 0, 0], 'Top plate'),
      P.rbox(0.16, 0.09, 0.16, 0.02, [-0.04, 0.41, -0.01], 'plastic', body, [0, 0, 0], 'Prism / viewfinder hump'),
      P.cyl(0.06, 0.03, [0.15, 0.39, 0.05], 'steel', chrome, [0, 0, 0], 'Shutter dial'),
      P.cyl(0.05, 0.035, [-0.19, 0.39, 0.05], 'steel', chrome, [0, 0, 0], 'ISO dial'),
      P.cyl(0.03, 0.04, [0.15, 0.4, 0.09], 'emissive', '#ffb547', [0, 0, 0], 'Shutter button'),
      P.pipe(0.13, 0.105, 0.3, [0.12, 0.2, 0.26], 'plastic', body, [PI / 2, 0, 0], 'Lens barrel'),
      P.tor(0.135, 0.02, [0.12, 0.2, 0.41], 'rubber', '#16191d', [0, 0, 0], 'Focus ring'),
      P.cyl(0.1, 0.012, [0.12, 0.2, 0.415], 'glass', '#1d3a5a', [PI / 2, 0, 0], 'Front element'),
      P.cyl(0.04, 0.02, [0.12, 0.2, 0.42], 'emissive', '#7df9ff', [PI / 2, 0, 0], 'Lens glint'),
      P.rbox(0.12, 0.1, 0.05, 0.015, [-0.18, 0.3, 0.125], 'plastic', body, [0, 0, 0], 'Grip'),
      P.rbox(0.07, 0.04, 0.05, 0.01, [-0.04, 0.465, -0.01], 'rubber', '#15181c', [0, 0, 0], 'Viewfinder eyepiece'),
    ];
  },

  /* ---------------- Home & architecture ---------------- */
  house: () => {
    const wall = '#e8dcc8', roof = '#8a3b2a', wood = '#7a5230', glass = '#9fe6ff';
    const parts = [
      P.box(4, 2.2, 3, [0, 1.1, 0], 'concrete', wall, [0, 0, 0], 'Main walls'),
      P.box(4.12, 0.18, 3.12, [0, 2.28, 0], 'concrete', '#bdb3a2', [0, 0, 0], 'Roof slab'),
      P.box(4.3, 0.12, 1.9, [0, 2.75, 0.82], 'concrete', roof, [rad(32), 0, 0], 'Roof front'),
      P.box(4.3, 0.12, 1.9, [0, 2.75, -0.82], 'concrete', roof, [rad(-32), 0, 0], 'Roof back'),
      P.box(0.12, 1.2, 0.05, [0, 1.1, 1.5], 'wood', wood, [0, 0, 0], 'Front door'),
      P.cyl(0.03, 0.06, [0.14, 1.05, 1.53], 'gold', '#ffc24a', [PI / 2, 0, 0], 'Door handle'),
      P.box(0.9, 0.9, 0.06, [1.3, 1.45, 1.5], 'glass', glass, [0, 0, 0], 'Window R'),
      P.box(0.9, 0.9, 0.06, [-1.3, 1.45, 1.5], 'glass', glass, [0, 0, 0], 'Window L'),
      P.box(0.06, 0.9, 0.9, [2.0, 1.45, 0.6], 'glass', glass, [0, 0, 0], 'Window side'),
      P.box(0.12, 0.12, 0.12, [1.4, 3.05, -0.3], 'concrete', '#8d7f6e', [0, 0, 0], 'Chimney'),
      P.box(1.6, 0.12, 1.2, [0, 0.06, 2.1], 'concrete', '#c8bfae', [0, 0, 0], 'Porch step'),
      P.box(0.12, 2.0, 0.12, [0.8, 1.0, 2.6], 'wood', wood, [0, 0, 0], 'Porch post R'),
      P.box(0.12, 2.0, 0.12, [-0.8, 1.0, 2.6], 'wood', wood, [0, 0, 0], 'Porch post L'),
      P.box(2.0, 0.1, 1.2, [0, 2.05, 2.1], 'concrete', roof, [rad(8), 0, 0], 'Porch roof'),
    ];
    return parts;
  },

  chair: () => {
    const wood = '#a9713d', fabric = '#2f6f8f';
    const parts = [
      P.rbox(0.5, 0.07, 0.5, 0.03, [0, 0.48, 0], 'wood', wood, [0, 0, 0], 'Seat frame'),
      P.rbox(0.44, 0.06, 0.44, 0.03, [0, 0.53, 0], 'matte', fabric, [0, 0, 0], 'Seat cushion'),
    ];
    for (const [x, z, n] of [[0.2, 0.2, 'FL'], [-0.2, 0.2, 'FR'], [0.2, -0.2, 'RL'], [-0.2, -0.2, 'RR']]) {
      parts.push(P.cyl(0.028, 0.46, [x, 0.23, z], 'wood', wood, [0, 0, 0], `Leg ${n}`));
    }
    parts.push(P.rbox(0.05, 0.62, 0.05, 0.015, [0.21, 0.82, -0.23], 'wood', wood, [rad(8), 0, 0], 'Back post R'));
    parts.push(P.rbox(0.05, 0.62, 0.05, 0.015, [-0.21, 0.82, -0.23], 'wood', wood, [rad(8), 0, 0], 'Back post L'));
    parts.push(P.rbox(0.46, 0.14, 0.05, 0.02, [0, 1.06, -0.27], 'wood', wood, [rad(8), 0, 0], 'Top rail'));
    parts.push(P.rbox(0.42, 0.14, 0.05, 0.02, [0, 0.86, -0.24], 'wood', wood, [rad(8), 0, 0], 'Mid rail'));
    parts.push(P.rbox(0.46, 0.04, 0.03, 0.01, [0, 0.16, 0.2], 'wood', wood, [0, 0, 0], 'Stretcher F'));
    parts.push(P.rbox(0.46, 0.04, 0.03, 0.01, [0, 0.16, -0.2], 'wood', wood, [0, 0, 0], 'Stretcher B'));
    return parts;
  },

  table: () => {
    const wood = '#8a5a33';
    return [
      P.rbox(1.5, 0.06, 0.9, 0.02, [0, 0.74, 0], 'wood', wood, [0, 0, 0], 'Table top'),
      P.box(1.34, 0.08, 0.74, [0, 0.67, 0], 'wood', '#6f4626', [0, 0, 0], 'Apron'),
      ...[[0.68, 0.38, 'FL'], [-0.68, 0.38, 'FR'], [0.68, -0.38, 'RL'], [-0.68, -0.38, 'RR']].map(([x, z, n]) =>
        P.cyl(0.035, 0.72, [x, 0.36, z], 'wood', '#7a4e2c', [0, 0, 0], `Leg ${n}`)),
      P.box(1.3, 0.04, 0.04, [0, 0.2, 0.38], 'wood', '#6f4626', [0, 0, 0], 'Stretcher F'),
      P.box(1.3, 0.04, 0.04, [0, 0.2, -0.38], 'wood', '#6f4626', [0, 0, 0], 'Stretcher B'),
    ];
  },

  lamp: () => {
    const base = '#2b323c', shade = '#ffb547';
    return [
      P.cyl(0.16, 0.03, [0, 0.015, 0], 'steel', '#3a424c', [0, 0, 0], 'Base'),
      P.cyl(0.012, 0.62, [0, 0.33, 0], 'steel', '#b8c2cc', [0, 0, 0], 'Stem'),
      P.cyl(0.018, 0.04, [0, 0.65, 0], 'steel', '#b8c2cc', [0, 0, 0], 'Joint'),
      P.cyl(0.012, 0.42, [0.1, 0.86, 0], 'steel', '#b8c2cc', [0, 0, rad(-28)], 'Arm'),
      P.cyl(0.04, 0.08, [0.2, 1.06, 0], 'emissive', '#fff2c2', [0, 0, 0], 'Bulb'),
      P.cone(0.2, 0.26, [0.2, 1.0, 0], 'matte', shade, [PI, 0, 0], 'Shade'),
      P.cyl(0.008, 0.9, [0.03, 0.5, 0.03], 'rubber', '#16191d', [rad(6), 0, rad(5)], 'Power cord'),
    ];
  },

  /* ---------------- Machines & industry ---------------- */
  engine: () => {
    const iron = '#5d666f', steel = '#b8c2cc', red = '#d6452f', alu = '#dfe6ea';
    const parts = [
      P.rbox(0.5, 0.36, 0.7, 0.04, [0, 0.34, 0], 'iron', iron, [0, 0, 0], 'Engine block'),
      P.rbox(0.42, 0.12, 0.6, 0.03, [0, 0.58, 0], 'aluminum', alu, [0, 0, 0], 'Cylinder head'),
      P.rbox(0.36, 0.1, 0.5, 0.03, [0, 0.69, 0], 'plastic', red, [0, 0, 0], 'Valve cover'),
      P.rbox(0.34, 0.16, 0.4, 0.03, [0, 0.16, 0], 'iron', '#4a525a', [0, 0, 0], 'Oil pan'),
      P.rbox(0.2, 0.2, 0.06, 0.02, [0, 0.56, -0.36], 'steel', steel, [0, 0, 0], 'Timing cover'),
      P.cyl(0.13, 0.03, [0, 0.56, -0.41], 'steel', steel, [PI / 2, 0, 0], 'Crank pulley'),
      P.cyl(0.08, 0.035, [0.0, 0.71, -0.4], 'steel', '#9aa5ae', [PI / 2, 0, 0], 'Cam pulley'),
      P.tor(0.11, 0.012, [0, 0.635, -0.43], 'rubber', '#16191d', [0, 0, 0], 'Timing belt'),
      P.tor(0.1, 0.014, [0, 0.635, -0.39], 'rubber', '#16191d', [0, 0, 0], 'Belt inner'),
      P.pipe(0.05, 0.04, 0.2, [0.16, 0.64, 0.36], 'steel', steel, [PI / 2, 0, 0], 'Exhaust port 1'),
      P.pipe(0.05, 0.04, 0.2, [-0.16, 0.64, 0.36], 'steel', steel, [PI / 2, 0, 0], 'Exhaust port 2'),
      P.box(0.1, 0.1, 0.5, [0.27, 0.56, 0.02], 'steel', '#8b949d', [0, 0, 0], 'Intake manifold'),
      P.cyl(0.07, 0.2, [0.36, 0.56, 0.05], 'steel', '#8b949d', [0, 0, PI / 2], 'Throttle body'),
      P.cyl(0.055, 0.07, [-0.3, 0.38, 0.2], 'steel', steel, [0, 0, PI / 2], 'Alternator'),
      P.cyl(0.13, 0.03, [0.25, 0.25, 0.12], 'iron', '#3d444b', [0, 0, PI / 2], 'Flywheel'),
      P.rbox(0.12, 0.42, 0.12, 0.03, [-0.12, 0.21, -0.2], 'iron', '#4a525a', [0, 0, 0], 'Mount bracket'),
    ];
    for (let i = 0; i < 4; i++) {
      parts.push(P.cyl(0.035, 0.08, [0.12, 0.74, -0.18 + i * 0.12], 'ceramic', '#f2eee6', [0, 0, 0], `Spark plug ${i + 1}`));
    }
    return parts;
  },

  /* ---------------- Science & space ---------------- */
  globe: () => {
    const parts = [
      P.cyl(0.2, 0.06, [0, 0.03, 0], 'wood', '#6f4626', [0, 0, 0], 'Base'),
      P.cyl(0.035, 0.12, [0, 0.12, 0], 'steel', '#b8c2cc', [0, 0, 0], 'Neck'),
      P.sph(0.4, [0, 0.74, 0], 'plastic', '#2f6fb0', [0, 0, 0], 'Ocean sphere'),
    ];
    // continents as flattened spheres
    const land = [[0.1, 0.3, 0.9, 0.5, 0.7], [-0.2, 0.15, 0.85, 0.6, 0.8], [0.05, 0.45, 0.85, 0.4, 0.5], [-0.35, 0.2, 0.75, 0.55, 0.75], [0.38, 0.2, 0.75, 0.5, 0.7], [0.2, 0.15, -0.9, 0.5, 0.6], [-0.25, 0.25, -0.85, 0.6, 0.8]];
    land.forEach(([x, y, z, sx, sy], i) => {
      const v = [x, y, z]; const len = Math.hypot(...v); v.forEach((q, k) => (v[k] = q / len));
      parts.push({ shape: 'sphere', params: { r: 0.4 }, pos: [0, 0.74, 0], scale: [0.42, 0.42, 0.42], rot: [Math.asin(-v[1]), Math.atan2(v[0], v[2]), 0], material: 'matte', color: '#57b35a', name: `Continent ${i + 1}` });
    });
    parts.push(P.tor(0.46, 0.02, [0, 0.74, 0], 'gold', '#ffc24a', [0, 0, 0], 'Meridian ring'));
    parts.push(P.tor(0.47, 0.03, [0, 0.74, 0], 'steel', '#9aa5ae', [PI / 2, 0, 0], 'Horizon ring'));
    parts.push(P.cyl(0.02, 0.04, [0, 1.2, 0], 'gold', '#ffc24a', [0, 0, 0], 'North finial'));
    parts.push(P.cyl(0.02, 0.04, [0, 0.28, 0], 'gold', '#ffc24a', [0, 0, 0], 'South finial'));
    return parts;
  },

  telescope: () => {
    const body = '#2a5f8a', trim = '#dfe6ea', dark = '#1b2026';
    return [
      P.cyl(0.02, 0.3, [0, 0.15, 0], 'steel', dark, [0, 0, 0], 'Tripod column'),
      P.cone(0.03, 0.5, [0.15, 0.15, 0.1], 'steel', dark, [rad(18), 0, rad(-18)], 'Leg 1'),
      P.cone(0.03, 0.5, [-0.15, 0.15, 0.1], 'steel', dark, [rad(18), 0, rad(18)], 'Leg 2'),
      P.cone(0.03, 0.5, [0, 0.15, -0.17], 'steel', dark, [rad(-18), 0, 0], 'Leg 3'),
      P.rbox(0.1, 0.08, 0.1, 0.02, [0, 0.32, 0], 'steel', trim, [0, 0, 0], 'Mount head'),
      P.cyl(0.11, 0.9, [0, 0.74, -0.1], 'plastic', body, [rad(-52), 0, 0], 'Optical tube'),
      P.pipe(0.12, 0.1, 0.12, [0, 1.08, 0.25], 'steel', trim, [rad(-52), 0, 0], 'Dew shield'),
      P.cyl(0.095, 0.02, [0, 1.07, 0.235], 'glass', '#7dd3ff', [rad(-52), 0, 0], 'Objective lens'),
      P.cyl(0.04, 0.14, [0, 0.36, -0.46], 'steel', dark, [rad(-52), 0, 0], 'Focuser'),
      P.cyl(0.025, 0.1, [0, 0.3, -0.56], 'rubber', dark, [rad(-52), 0, 0], 'Eyepiece'),
      P.cyl(0.03, 0.03, [0.12, 0.34, -0.1], 'steel', trim, [0, 0, PI / 2], 'Focus knob'),
    ];
  },

};

export const CATALOG = [
  { key: 'car', name: 'Sports Car', em: '🚗', cat: 'Vehicles', desc: 'Body, cabin, glass, lights, chassis, 4 wheels', build: BUILDERS.car },
  { key: 'bicycle', name: 'Bicycle', em: '🚲', cat: 'Vehicles', desc: 'Frame, wheels, spokes, drivetrain', build: BUILDERS.bicycle },
  { key: 'rocket', name: 'Rocket', em: '🚀', cat: 'Vehicles', desc: 'Stages, nose cone, fins, engine', build: BUILDERS.rocket },
  { key: 'drone', name: 'Quadcopter Drone', em: '🛸', cat: 'Vehicles', desc: 'Arms, motors, props, camera', build: BUILDERS.drone },
  { key: 'smartphone', name: 'Smartphone', em: '📱', cat: 'Electronics', desc: 'Frame, glass, display, cameras', build: BUILDERS.smartphone },
  { key: 'laptop', name: 'Laptop', em: '💻', cat: 'Electronics', desc: 'Chassis, 40 keys, trackpad, screen', build: BUILDERS.laptop },
  { key: 'headphones', name: 'Headphones', em: '🎧', cat: 'Electronics', desc: 'Headband, cushions, housings', build: BUILDERS.headphones },
  { key: 'watch', name: 'Smart Watch', em: '⌚', cat: 'Electronics', desc: 'Case, crystal, hands, strap links', build: BUILDERS.watch },
  { key: 'camera', name: 'Camera', em: '📷', cat: 'Electronics', desc: 'Body, dials, lens barrel, glass', build: BUILDERS.camera },
  { key: 'house', name: 'House', em: '🏠', cat: 'Architecture', desc: 'Walls, roof, door, windows, porch', build: BUILDERS.house },
  { key: 'chair', name: 'Chair', em: '🪑', cat: 'Architecture', desc: 'Seat, cushion, legs, back rails', build: BUILDERS.chair },
  { key: 'table', name: 'Table', em: '🪵', cat: 'Architecture', desc: 'Top, apron, legs, stretchers', build: BUILDERS.table },
  { key: 'lamp', name: 'Desk Lamp', em: '💡', cat: 'Architecture', desc: 'Base, stem, arm, shade, bulb', build: BUILDERS.lamp },
  { key: 'engine', name: 'Engine', em: '⚙️', cat: 'Machines', desc: 'Block, head, pulleys, manifold, plugs', build: BUILDERS.engine },
  { key: 'globe', name: 'Globe', em: '🌍', cat: 'Science', desc: 'Sphere, continents, rings, base', build: BUILDERS.globe },
  { key: 'telescope', name: 'Telescope', em: '🔭', cat: 'Science', desc: 'Tripod, tube, lenses, focuser', build: BUILDERS.telescope },
];

export function buildCatalogItem(key) {
  const item = CATALOG.find((c) => c.key === key);
  if (!item) return { name: 'Model', parts: [] };
  return { name: item.name, parts: item.build() };
}

/* ================================================================== */
/* ATOMIC ELEMENTS — the 118 periodic-table elements                   */
/* ================================================================== */

const SYMBOLS = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'];
const NAMES = ['Hydrogen', 'Helium', 'Lithium', 'Beryllium', 'Boron', 'Carbon', 'Nitrogen', 'Oxygen', 'Fluorine', 'Neon', 'Sodium', 'Magnesium', 'Aluminium', 'Silicon', 'Phosphorus', 'Sulfur', 'Chlorine', 'Argon', 'Potassium', 'Calcium', 'Scandium', 'Titanium', 'Vanadium', 'Chromium', 'Manganese', 'Iron', 'Cobalt', 'Nickel', 'Copper', 'Zinc', 'Gallium', 'Germanium', 'Arsenic', 'Selenium', 'Bromine', 'Krypton', 'Rubidium', 'Strontium', 'Yttrium', 'Zirconium', 'Niobium', 'Molybdenum', 'Technetium', 'Ruthenium', 'Rhodium', 'Palladium', 'Silver', 'Cadmium', 'Indium', 'Tin', 'Antimony', 'Tellurium', 'Iodine', 'Xenon', 'Caesium', 'Barium', 'Lanthanum', 'Cerium', 'Praseodymium', 'Neodymium', 'Promethium', 'Samarium', 'Europium', 'Gadolinium', 'Terbium', 'Dysprosium', 'Holmium', 'Erbium', 'Thulium', 'Ytterbium', 'Lutetium', 'Hafnium', 'Tantalum', 'Tungsten', 'Rhenium', 'Osmium', 'Iridium', 'Platinum', 'Gold', 'Mercury', 'Thallium', 'Lead', 'Bismuth', 'Polonium', 'Astatine', 'Radon', 'Francium', 'Radium', 'Actinium', 'Thorium', 'Protactinium', 'Uranium', 'Neptunium', 'Plutonium', 'Americium', 'Curium', 'Berkelium', 'Californium', 'Einsteinium', 'Fermium', 'Mendelevium', 'Nobelium', 'Lawrencium', 'Rutherfordium', 'Dubnium', 'Seaborgium', 'Bohrium', 'Hassium', 'Meitnerium', 'Darmstadtium', 'Roentgenium', 'Copernicium', 'Nihonium', 'Flerovium', 'Moscovium', 'Livermorium', 'Tennessine', 'Oganesson'];
const GROUPS = ['Nonmetal', 'Noble gas', 'Alkali metal', 'Alkaline earth', 'Metalloid', 'Nonmetal', 'Nonmetal', 'Nonmetal', 'Halogen', 'Noble gas', 'Alkali metal', 'Alkaline earth', 'Post-transition metal', 'Metalloid', 'Nonmetal', 'Nonmetal', 'Halogen', 'Noble gas', 'Alkali metal', 'Alkaline earth'];
const CAT_COLOR = {
  'Nonmetal': '#3ee8ff', 'Noble gas': '#9b5cff', 'Alkali metal': '#ff5fa2', 'Alkaline earth': '#ffb547',
  'Metalloid': '#57f2a4', 'Halogen': '#8ee04a', 'Post-transition metal': '#7fa3b3', 'Transition metal': '#ff8a5c',
  'Lanthanide': '#f2d16b', 'Actinide': '#d98cff', 'Superheavy': '#ff5d6c',
};
function categoryFor(z) {
  if (z <= 20) return GROUPS[z - 1];
  if (z >= 21 && z <= 30 || z >= 39 && z <= 48 || z >= 72 && z <= 80 || z >= 104) return z >= 104 ? 'Superheavy' : 'Transition metal';
  if (z >= 57 && z <= 71) return 'Lanthanide';
  if (z >= 89 && z <= 103) return 'Actinide';
  if ([31, 32, 33, 34, 49, 50, 51, 52, 81, 82, 83, 84, 113, 114, 115, 116].includes(z)) return (z === 32 || z === 33 || z === 51 || z === 52) ? 'Metalloid' : 'Post-transition metal';
  if ([35, 53, 85, 117].includes(z)) return 'Halogen';
  if ([36, 54, 86, 118].includes(z)) return 'Noble gas';
  if ([13, 14, 15, 16, 113, 114, 115, 116].includes(z)) return 'Metalloid';
  return 'Nonmetal';
}

/** Electron count per principal shell using the Madelung (aufbau) filling order. */
export function shellsFor(z) {
  // [principal quantum number n, capacity]
  const order = [[1, 2], [2, 2], [2, 6], [3, 2], [3, 6], [4, 2], [3, 10], [4, 6], [5, 2], [4, 10], [5, 6], [6, 2], [4, 14], [5, 10], [6, 6], [7, 2], [5, 14], [6, 10], [7, 6]];
  let left = z;
  const shells = [0, 0, 0, 0, 0, 0, 0];
  for (const [n, cap] of order) {
    if (left <= 0) break;
    const take = Math.min(cap, left);
    shells[n - 1] += take;
    left -= take;
  }
  return shells.filter((c) => c > 0);
}

export const ELEMENTS = SYMBOLS.map((symbol, i) => {
  const z = i + 1;
  const cat = categoryFor(z);
  return { z, symbol, name: NAMES[i], cat, color: CAT_COLOR[cat], shells: shellsFor(z) };
});

export const SHELL_NAMES = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

/** Neutron count used by the visual atom model (follows the valley of stability, N/Z ≈ 1 → 1.5) */
export function neutronCount(z) {
  if (z <= 1) return 0;
  const ratio = Math.min(1.6, 1 + 0.5 * Math.pow(z / 80, 1.1));
  return Math.round(z * ratio);
}

function packCluster(n, R, minDist, rnd) {
  const pts = [];
  let guard = 0;
  while (pts.length < n && guard < n * 60) {
    guard++;
    const x = (rnd() * 2 - 1) * R, y = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R;
    if (x * x + y * y + z * z > R * R) continue;
    let ok = true;
    for (const p of pts) {
      const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z;
      if (dx * dx + dy * dy + dz * dz < minDist * minDist) { ok = false; break; }
    }
    if (ok) pts.push([x, y, z]);
  }
  return pts;
}

/**
 * Interactive Bohr-style atomic model of element z:
 *  - Protons  : compound cluster of red spheres  (count ×Z)
 *  - Neutrons : compound cluster of blue spheres (count ×N)
 *  - For every electron shell: a coloured orbit ring + a compound of electron spheres.
 * All of them are separate parts: take any out, clone any, hide any.
 */
export function buildAtom(z) {
  const e = ELEMENTS[Math.max(1, Math.min(118, z)) - 1];
  const neutrons = neutronCount(z);
  const parts = [];
  let seed = 1000 + z * 977;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // visual nucleon counts (capped so even Oganesson stays smooth)
  const pShown = Math.min(z, 20);
  const nShown = Math.min(neutrons, 24);
  const nucleonR = 0.055;
  const R = 0.06 + Math.cbrt(pShown + nShown) * 0.05;
  const minDist = nucleonR * 1.55;

  const pPts = packCluster(pShown, R, minDist, rnd);
  const nPts = packCluster(nShown, R, minDist, rnd);
  parts.push({
    shape: 'compound', name: `Protons ×${z}`, material: 'emissive', color: '#ff5d6c', pos: [0, 0, 0], rot: [0, 0, 0],
    params: { parts: pPts.map((p) => ({ shape: 'lowSphere', params: { r: nucleonR }, pos: p })) },
  });
  if (neutrons > 0) {
    parts.push({
      shape: 'compound', name: `Neutrons ×${neutrons}`, material: 'steel', color: '#6fa8ff', pos: [0, 0, 0], rot: [0, 0, 0],
      params: { parts: nPts.map((p) => ({ shape: 'lowSphere', params: { r: nucleonR }, pos: p })) },
    });
  }

  const tilt = [0.55, -0.95, 0.28, 1.15, -0.42, 0.82, -0.2];
  e.shells.forEach((count, si) => {
    const radius = R * 1.25 + 0.15 + si * 0.13;
    const rot = [tilt[si % tilt.length], si * 0.55, 0];
    parts.push({
      shape: 'torus', params: { r: radius, t: 0.0045 }, pos: [0, 0, 0], rot, material: 'emissive', color: e.color,
      name: `Shell ${SHELL_NAMES[si] || si + 1} orbit`,
    });
    const eParts = [];
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + si * 0.4;
      eParts.push({ shape: 'lowSphere', params: { r: 0.028 }, pos: [Math.cos(a) * radius, Math.sin(a) * radius, 0] });
    }
    parts.push({
      shape: 'compound', params: { parts: eParts }, pos: [0, 0, 0], rot, material: 'emissive', color: '#e9fbff',
      name: `Shell ${SHELL_NAMES[si] || si + 1} · ${count} e⁻`,
    });
  });
  return { name: `${e.name} (${e.symbol}) · Z=${e.z}`, parts, element: e };
}

/* ---------------- Subatomic particles ---------------- */

export function buildSubatomic(key) {
  const quark = (pos, color) => ({ shape: 'lowSphere', params: { r: 0.085 }, pos, material: 'emissive', color });
  const up = '#ff5d6c', down = '#5fa8ff', anti = '#ffe45e';
  if (key === 'proton') {
    return {
      name: 'Proton (uud)', parts: [
        { shape: 'compound', name: 'Up quarks ×2', material: 'emissive', color: up, pos: [0, 0, 0], params: { parts: [quark([0.11, 0.06, 0], up), quark([-0.11, 0.06, 0.05], up)] } },
        { shape: 'compound', name: 'Down quark ×1', material: 'emissive', color: down, pos: [0, 0, 0], params: { parts: [quark([0, -0.1, -0.04], down)] } },
        { shape: 'torusKnot', name: 'Gluon field', material: 'emissive', color: '#ffe45e', pos: [0, 0, 0], params: { r: 0.2, t: 0.018 }, scale: [1, 1, 1] },
      ],
    };
  }
  if (key === 'neutron') {
    return {
      name: 'Neutron (udd)', parts: [
        { shape: 'compound', name: 'Up quark ×1', material: 'emissive', color: up, pos: [0, 0, 0], params: { parts: [quark([0.11, 0.05, 0], up)] } },
        { shape: 'compound', name: 'Down quarks ×2', material: 'emissive', color: down, pos: [0, 0, 0], params: { parts: [quark([-0.1, 0.05, 0.05], down), quark([0, -0.1, -0.04], down)] } },
        { shape: 'torusKnot', name: 'Gluon field', material: 'emissive', color: '#ffe45e', pos: [0, 0, 0], params: { r: 0.2, t: 0.018 } },
      ],
    };
  }
  if (key === 'electron') {
    return {
      name: 'Electron (e⁻)', parts: [
        { shape: 'sphere', name: 'Electron', material: 'emissive', color: '#ffe45e', pos: [0, 0, 0], params: { r: 0.14 } },
        { shape: 'torus', name: 'Charge ring 1', material: 'emissive', color: '#3ee8ff', pos: [0, 0, 0], rot: [0.7, 0.3, 0], params: { r: 0.24, t: 0.012 } },
        { shape: 'torus', name: 'Charge ring 2', material: 'emissive', color: '#3ee8ff', pos: [0, 0, 0], rot: [-0.6, 0.9, 0.4], params: { r: 0.24, t: 0.012 } },
      ],
    };
  }
  if (key === 'photon') {
    return {
      name: 'Photon (γ)', parts: [
        { shape: 'torusKnot', name: 'EM wave packet', material: 'emissive', color: '#3ee8ff', pos: [0, 0, 0], params: { r: 0.24, t: 0.04, p: 2, q: 5 } },
        { shape: 'sphere', name: 'Core', material: 'emissive', color: '#ffffff', pos: [0, 0, 0], params: { r: 0.08 } },
      ],
    };
  }
  if (key === 'alpha') {
    const pts = [[0.11, 0.09, 0], [-0.11, 0.09, 0], [0, -0.11, 0.06], [0.01, 0.0, -0.11]];
    return {
      name: 'Alpha particle (He-4 nucleus)', parts: [
        { shape: 'compound', name: 'Protons ×2', material: 'emissive', color: up, pos: [0, 0, 0], params: { parts: pts.slice(0, 2).map((p) => ({ shape: 'lowSphere', params: { r: 0.1 }, pos: p })) } },
        { shape: 'compound', name: 'Neutrons ×2', material: 'steel', color: '#6fa8ff', pos: [0, 0, 0], params: { parts: pts.slice(2).map((p) => ({ shape: 'lowSphere', params: { r: 0.1 }, pos: p })) } },
      ],
    };
  }
  if (key === 'quark') {
    return {
      name: 'Quark (up)', parts: [
        { shape: 'sphere', name: 'Up quark', material: 'emissive', color: up, pos: [0, 0, 0], params: { r: 0.14 } },
        { shape: 'torusKnot', name: 'Colour charge field', material: 'emissive', color: anti, pos: [0, 0, 0], params: { r: 0.22, t: 0.02, p: 3, q: 2 } },
      ],
    };
  }
  return { name: key, parts: [] };
}

export const SUBATOMIC = [
  { key: 'proton', name: 'Proton', em: '🔴', sub: 'uud · +1 charge · 938 MeV' },
  { key: 'neutron', name: 'Neutron', em: '🔵', sub: 'udd · 0 charge · 940 MeV' },
  { key: 'electron', name: 'Electron', em: '🟡', sub: 'lepton · −1 charge' },
  { key: 'quark', name: 'Up Quark', em: '🟠', sub: 'fundamental · +2/3 e' },
  { key: 'alpha', name: 'Alpha Particle', em: '⚛', sub: '2p + 2n · He nucleus' },
  { key: 'photon', name: 'Photon', em: '〰', sub: 'quantum of light' },
];

/* ================================================================== */
/* Primitive / atomic shape palette used by the Add tool & Elements tab */
/* ================================================================== */

export const PRIMITIVES = [
  { key: 'box', name: 'Box', em: '◼', material: 'plastic', color: '#3e8ed0', params: { w: 0.4, h: 0.4, d: 0.4 } },
  { key: 'roundedBox', name: 'Rounded Box', em: '▢', material: 'plastic', color: '#3e8ed0', params: { w: 0.4, h: 0.4, d: 0.4, r: 0.06 } },
  { key: 'sphere', name: 'Sphere', em: '●', material: 'plastic', color: '#ff7a3d', params: { r: 0.22 } },
  { key: 'cylinder', name: 'Cylinder', em: '⬭', material: 'steel', color: '#b9c6d0', params: { r: 0.16, h: 0.5 } },
  { key: 'cone', name: 'Cone', em: '▲', material: 'plastic', color: '#ffb547', params: { r: 0.22, h: 0.5 } },
  { key: 'capsule', name: 'Capsule', em: '⬮', material: 'plastic', color: '#57f2a4', params: { r: 0.12, len: 0.35 } },
  { key: 'torus', name: 'Torus', em: '◎', material: 'gold', color: '#ffc24a', params: { r: 0.26, t: 0.08 } },
  { key: 'tube', name: 'Hollow Tube', em: '◯', material: 'aluminum', color: '#dfe6ea', params: { r: 0.14, len: 0.5 } },
  { key: 'pipe', name: 'Thick Pipe', em: '⬤', material: 'steel', color: '#b9c6d0', params: { ro: 0.2, ri: 0.13, h: 0.5 } },
  { key: 'prism', name: 'Prism (6)', em: '⬢', material: 'plastic', color: '#9b5cff', params: { r: 0.3, sides: 6, depth: 0.28 } },
  { key: 'gear', name: 'Gear', em: '⚙', material: 'steel', color: '#b9c6d0', params: { ro: 0.34, teeth: 14, depth: 0.14 } },
  { key: 'star', name: 'Star', em: '★', material: 'gold', color: '#ffc24a', params: { r: 0.32, points: 5, depth: 0.12 } },
  { key: 'heart', name: 'Heart', em: '♥', material: 'plastic', color: '#ff5fa2', params: { r: 0.3, depth: 0.16 } },
  { key: 'arrow', name: 'Arrow', em: '➜', material: 'plastic', color: '#3ee8ff', params: { r: 0.3, depth: 0.1 } },
  { key: 'cross', name: 'Plus / Cross', em: '✚', material: 'plastic', color: '#57f2a4', params: { r: 0.32, depth: 0.12 } },
  { key: 'boltShape', name: 'Lightning', em: '⚡', material: 'emissive', color: '#ffe45e', params: { r: 0.3, depth: 0.08 } },
  { key: 'wedge', name: 'Wedge', em: '◺', material: 'wood', color: '#a9713d', params: { w: 0.42, h: 0.36, d: 0.42 } },
  { key: 'torusKnot', name: 'Torus Knot', em: '❖', material: 'copper', color: '#d2794a', params: { r: 0.2, t: 0.06 } },
  { key: 'spring', name: 'Spring', em: '⌇', material: 'steel', color: '#b9c6d0', params: { r: 0.18, wire: 0.025, turns: 6, len: 0.5 } },
  { key: 'lens', name: 'Lens', em: '◉', material: 'glass', color: '#9fe6ff', params: { r: 0.24, t: 0.07 } },
  { key: 'text', name: '3D Text', em: 'T', material: 'emissive', color: '#3ee8ff', params: { text: 'HOLO', size: 0.22, depth: 0.07 } },
  { key: 'plane', name: 'Plane', em: '▭', material: 'matte', color: '#d9dee3', params: { w: 0.6, h: 0.6 } },
];

export function buildPrimitive(key, overrides = {}) {
  const p = PRIMITIVES.find((x) => x.key === key);
  if (!p) return null;
  return {
    shape: p.key, params: { ...p.params, ...overrides }, material: p.material, color: p.color, name: p.name,
  };
}

/* Elements tab listing: a small curated palette of "building block" shapes + full 118 element atoms */
export const ELEMENT_PALETTE = PRIMITIVES;
