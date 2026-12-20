// Single source of truth for the rooftop apartment design (version 5).
// Coordinates (metres) = roof coordinates:
//   X: west -> east (0 = left edge as you face forward out of the stair door, 18 = right edge)
//   Y: back -> front (0 = closed back edge, 12 = front edge / street)
// 3D: three.x = X, three.z = Y, three.y = up.

export const SITE = {
  assumed: true,
  roofW: 18.0, roofD: 12.0,                         // given by the owner: 18 m side to side, 12 m front to back
  stair: { x0: 7.5, x1: 10.5, y0: 0, y1: 5.0, door: [8.5, 9.5] }, // assumed 3 x 5 m, centred on the dividing line
  landing: [7.5, 5.0, 10.5, 8.57],
  parapetH: 1.0, parapetT: 0.2,
  floorsBelow: 1, floorH: 3.4                        // one-storey house (dar)
};

export const WALL = { ext: 0.25, int: 0.12, h: 2.80, low: 2.45, slab: 0.22 };

// Outer envelope: the owner's half (X 9..18) minus the stair room and landing = a small L
export const ENV = [[10.5, 0, 18.0, 12.0], [9.0, 8.57, 10.5, 12.0]];
export const ENV_POLY = [[10.5, 0], [18.0, 0], [18.0, 12.0], [9.0, 12.0], [9.0, 8.57], [10.5, 8.57]];
export const gross = () => ENV.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0);

export const WALLS = [
  { id: 'B', x0: 10.5, y0: 0, x1: 18.0, y1: 0.25, ext: true },
  { id: 'F', x0: 9.0, y0: 11.75, x1: 18.0, y1: 12.0, ext: true },
  { id: 'W', x0: 10.5, y0: 0.25, x1: 10.75, y1: 8.57, ext: true },   // beside the stair room, then faces the landing
  { id: 'J', x0: 9.0, y0: 8.57, x1: 10.75, y1: 8.82, ext: true },    // back of the L foot, faces the stair door: solid
  { id: 'WL', x0: 9.0, y0: 8.82, x1: 9.25, y1: 11.75, ext: true },   // on the dividing line of the roof
  { id: 'E', x0: 17.75, y0: 0.25, x1: 18.0, y1: 11.75, ext: true },
  { id: 'w1', x0: 14.19, y0: 0.25, x1: 14.31, y1: 5.0 },             // between the two bedrooms (equal rooms: 3.44 m each)
  { id: 'w2', x0: 10.75, y0: 5.0, x1: 17.75, y1: 5.12 },             // bedrooms / hall
  { id: 'w3', x0: 15.42, y0: 5.12, x1: 15.54, y1: 8.27 },            // bathroom west wall
  { id: 'w4', x0: 14.42, y0: 8.27, x1: 17.75, y1: 8.39 },            // bathroom + passage / kitchen
  { id: 'w5', x0: 14.30, y0: 6.24, x1: 14.42, y1: 11.75 },           // living + guest salon / passage + kitchen
  { id: 'w6', x0: 11.90, y0: 6.24, x1: 14.30, y1: 6.36 },            // hides the bedroom hall from the living room
  { id: 'w7', x0: 10.75, y0: 8.70, x1: 14.30, y1: 8.82 }             // small living room / guest salon
];

// a0/a1 = position along the wall axis (X for horizontal walls, Y for vertical walls)
// door: hinge = end with the hinges; into = +1/-1 side the leaf opens into; open = leaf angle in the 3D model
export const OPENINGS = [
  { id: 'D1', wall: 'W', type: 'door', a0: 7.35, a1: 8.30, head: 2.30, hinge: 'a0', into: +1, open: 0.2,
    name: 'باب المدخل الرئيسي', spec: 'باب أمان معزول، كسوة خشب بلوط، 0.95 × 2.30، على الجدار الجانبي (مش مقابل باب الدرج)' },
  { id: 'D2', wall: 'w2', type: 'door', a0: 13.25, a1: 14.05, head: 2.20, hinge: 'a1', into: -1, open: 0.0,
    name: 'باب غرفة النوم الثانية', spec: 'باب خشب مصمت بلوط، 0.80 × 2.20' },
  { id: 'D3', wall: 'w2', type: 'door', a0: 14.45, a1: 15.25, head: 2.20, hinge: 'a0', into: -1, open: 0.0,
    name: 'باب غرفة النوم الرئيسية', spec: 'باب خشب مصمت بلوط، 0.80 × 2.20' },
  { id: 'D4', wall: 'w3', type: 'door', a0: 5.40, a1: 6.20, head: 2.20, hinge: 'a0', into: +1, open: 0.0,
    name: 'باب الحمام', spec: 'باب خشب مقاوم للرطوبة مع فتحة تهوية سفلية، 0.80 × 2.20' },
  { id: 'D5', wall: 'w4', type: 'door', a0: 14.50, a1: 15.25, head: 2.20, hinge: 'a0', into: +1, open: 1.2,
    name: 'باب المطبخ (من الممر)', spec: 'باب خشب بلوط مع فتحة تهوية سفلية، 0.75 × 2.20' },
  { id: 'D6', wall: 'w7', type: 'door', a0: 10.95, a1: 11.75, head: 2.20, hinge: 'a0', into: +1, open: 0.0, glass: true,
    name: 'باب غرفة الضيوف', spec: 'زجاج مصنفر بإطار بلوط، 0.80 × 2.20، بيدخّل ضو للصالون الصغير' },
  // Windows: one modern family. Slim black aluminium frames, double glazing, every head at 2.40 so the tops line up.
  { id: 'W1', wall: 'B', type: 'window', a0: 11.57, a1: 13.37, sill: 0.90, head: 2.40, curtain: true, style: 'slide',
    name: 'شباك غرفة النوم الثانية', spec: 'نفس شباك الرئيسية: 1.80 × 1.50، ألمنيوم أسود نحيف، زجاج مزدوج، جرّار، مع ستارة شيفون وستارة تعتيم' },
  { id: 'W2', wall: 'B', type: 'window', a0: 15.20, a1: 16.86, sill: 1.90, head: 2.40, style: 'fixed',
    name: 'شباك علوي فوق سرير الرئيسية', spec: 'شريط علوي 1.66 × 0.50 للخصوصية والتهوية، قلّاب، نفس الإطار الأسود' },
  { id: 'W3', wall: 'E', type: 'window', a0: 1.30, a1: 3.10, sill: 0.90, head: 2.40, curtain: true, style: 'slide',
    name: 'شباك غرفة النوم الرئيسية', spec: '1.80 × 1.50، ألمنيوم أسود نحيف، زجاج مزدوج، جرّار، مع ستارة شيفون وستارة تعتيم' },
  { id: 'W4', wall: 'E', type: 'window', a0: 5.85, a1: 7.05, sill: 1.70, head: 2.30, frost: true, style: 'fixed',
    name: 'شباك الحمام', spec: 'شريط 1.20 × 0.60 زجاج مصنفر، قلّاب للتهوية، نفس الإطار الأسود' },
  { id: 'W5', wall: 'E', type: 'window', a0: 9.10, a1: 10.50, sill: 1.05, head: 2.40, style: 'tilt',
    name: 'شباك المطبخ', spec: '1.40 × 1.35 فوق المجلى، جزء قلّاب وجزء ثابت، إطار أسود' },
  { id: 'W6', wall: 'F', type: 'window', a0: 10.45, a1: 12.95, sill: 0.90, head: 2.40, curtain: true, style: 'slide',
    name: 'شباك غرفة الضيوف', spec: '2.50 × 1.50، ألمنيوم أسود نحيف، زجاج مزدوج، جرّار، مع ستارة شيفون' },
  { id: 'W7', wall: 'F', type: 'window', a0: 15.32, a1: 16.92, sill: 0.90, head: 2.40, style: 'slide',
    name: 'شباك طاولة المطبخ', spec: '1.60 × 1.50 قدام الطاولة، ألمنيوم أسود نحيف، زجاج مزدوج، جرّار' },
  { id: 'W8', wall: 'W', type: 'window', a0: 6.45, a1: 7.15, sill: 1.70, head: 2.40, frost: true, style: 'fixed',
    name: 'شباك الصالون الصغير', spec: 'علوي جنب باب الشقة، زجاج مصنفر للخصوصية، قلّاب، نفس الإطار الأسود' }
];

// Rooms: rects (interior clear)
export const ROOMS = [
  { id: 'master', name: 'غرفة النوم الرئيسية', short: 'النوم الرئيسية', rects: [[14.31, 0.25, 17.75, 5.0]], floor: 'oak', ceil: WALL.h },
  { id: 'guest', name: 'غرفة النوم الثانية', short: 'غرفة النوم 2', rects: [[10.75, 0.25, 14.19, 5.0]], floor: 'oak', ceil: WALL.h },
  { id: 'salon', name: 'غرفة الضيوف', rects: [[9.25, 8.82, 14.30, 11.75]], floor: 'stone', ceil: WALL.h },
  { id: 'living', name: 'الصالون الصغير والمدخل', short: 'الصالون', rects: [[10.75, 6.36, 14.30, 8.70]], floor: 'stone', ceil: WALL.h },
  { id: 'kitchen', name: 'المطبخ مع طاولة طعام', short: 'المطبخ', rects: [[14.42, 8.39, 17.75, 11.75]], floor: 'stone', ceil: WALL.h },
  { id: 'bath', name: 'الحمام', rects: [[15.54, 5.12, 17.75, 8.27]], floor: 'bathtile', ceil: WALL.low },
  { id: 'hall', name: 'الممر', rects: [[10.75, 5.12, 15.42, 6.24], [14.42, 6.24, 15.42, 8.27], [10.75, 6.24, 11.90, 6.36]], floor: 'stone', ceil: WALL.low }
];

export const area = r => r.rects.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0);
export function roomAt(x, y) {
  for (const r of ROOMS) for (const [a, b, c, d] of r.rects) if (x >= a - 1e-6 && x <= c + 1e-6 && y >= b - 1e-6 && y <= d + 1e-6) return r;
  return null;
}

// Furniture. x,y = min corner, w along X, d along Y. face = side the usable front looks to.
export const FURN = [
  // bedroom 2
  { t: 'bed', room: 'guest', x: 10.77, y: 2.45, w: 1.95, d: 1.40, head: '-x' },
  { t: 'nightstand', x: 10.77, y: 1.99, w: 0.42, d: 0.42 },
  { t: 'nightstand', x: 10.77, y: 3.89, w: 0.42, d: 0.42 },
  { t: 'wardrobe', x: 13.61, y: 0.25, w: 0.58, d: 1.90, face: '-x' },
  { t: 'desk', x: 11.895, y: 0.25, w: 1.15, d: 0.55 },        // centred under the window
  { t: 'chair', x: 12.23, y: 0.83, w: 0.48, d: 0.48, face: '-y' },
  { t: 'rug', x: 11.25, y: 2.20, w: 1.80, d: 1.90, color: 0xcfc3ae },
  { t: 'art', x: 10.75, y: 2.55, w: 0.04, d: 1.20, face: '+x', z0: 1.20, z1: 2.05, k: 2 },   // above the bed
  // master bedroom
  { t: 'wardrobe', x: 15.40, y: 4.38, w: 2.35, d: 0.62, face: '-y' },   // on the hall wall: the 3.44 m room is too narrow beside the bed
  { t: 'bed', room: 'master', x: 15.23, y: 0.27, w: 1.60, d: 2.05, head: '-y' },
  { t: 'nightstand', x: 14.78, y: 0.27, w: 0.42, d: 0.42 },
  { t: 'nightstand', x: 16.86, y: 0.27, w: 0.42, d: 0.42 },
  { t: 'armchair', x: 14.36, y: 2.85, w: 0.78, d: 0.78, back: '-x' },
  { t: 'rug', x: 15.03, y: 1.30, w: 2.00, d: 1.80, color: 0xd8cdb9 },
  { t: 'art', x: 14.31, y: 2.55, w: 0.04, d: 0.90, face: '+x', z0: 1.25, z1: 2.05, k: 1 },   // above the armchair
  // bathroom
  { t: 'shower', x: 16.65, y: 5.12, w: 1.10, d: 1.80, glass: 'x0' },
  { t: 'vanity', x: 15.64, y: 7.75, w: 1.00, d: 0.52, face: '-y' },
  { t: 'wc', x: 17.00, y: 7.57, w: 0.40, d: 0.70, back: '+y' },
  // hall
  { t: 'shoecab', x: 10.75, y: 5.18, w: 0.30, d: 0.95, face: '+x' },
  // small living room
  { t: 'sofa', x: 11.95, y: 7.75, w: 2.30, d: 0.95, back: '+y' },
  { t: 'tvwall', x: 12.10, y: 6.36, w: 2.00, d: 0.30, face: '+y', tv: 0.48 },
  // guest salon (foot of the L)
  { t: 'sofa', x: 10.28, y: 10.78, w: 3.00, d: 0.95, back: '+y' },
  { t: 'sofa', x: 13.33, y: 9.00, w: 0.95, d: 1.75, back: '+x' },
  { t: 'sofa', x: 9.27, y: 9.00, w: 0.95, d: 1.75, back: '-x' },
  { t: 'coffee', x: 11.23, y: 9.75, w: 1.10, d: 0.65 },
  { t: 'rug', x: 10.40, y: 9.15, w: 2.80, d: 1.90, color: 0xbfb3a0 },
  { t: 'lamp', x: 9.55, y: 11.12, w: 0.30, d: 0.30 },
  { t: 'art', x: 9.25, y: 9.45, w: 0.04, d: 1.40, face: '+x', z0: 1.30, z1: 2.20, k: 0 },
  { t: 'plant', x: 13.65, y: 11.10, w: 0.40, d: 0.40 },
  // kitchen with its dining table (beside the bathroom)
  { t: 'counter', x: 15.30, y: 8.39, w: 2.45, d: 0.62, face: '+y', cooktop: true },
  { t: 'fridge', x: 14.42, y: 9.20, w: 0.65, d: 0.72, face: '+x' },
  { t: 'tall', x: 14.42, y: 9.92, w: 0.62, d: 0.60, face: '+x' },
  { t: 'counter', x: 17.13, y: 9.01, w: 0.62, d: 1.59, face: '-x', sink: true },
  { t: 'table', x: 15.70, y: 10.30, w: 0.85, d: 1.40 },
  { t: 'chair', x: 15.22, y: 10.45, w: 0.46, d: 0.46, face: '+x' },
  { t: 'chair', x: 15.22, y: 11.10, w: 0.46, d: 0.46, face: '+x' },
  { t: 'chair', x: 16.57, y: 10.45, w: 0.46, d: 0.46, face: '-x' },
  { t: 'chair', x: 16.57, y: 11.10, w: 0.46, d: 0.46, face: '-x' }
];

// Ceiling light points
export const LIGHTS = [
  { x: 12.2, y: 1.7, k: 'down' }, { x: 12.3, y: 4.0, k: 'down' }, { x: 16.0, y: 3.2, k: 'down' }, { x: 15.0, y: 3.6, k: 'down' },
  { x: 11.5, y: 5.68, k: 'down' }, { x: 13.4, y: 5.68, k: 'down' }, { x: 14.92, y: 7.2, k: 'down' },
  { x: 16.1, y: 7.2, k: 'down' }, { x: 17.2, y: 6.0, k: 'down' },
  { x: 11.3, y: 7.5, k: 'down' }, { x: 13.1, y: 7.4, k: 'down' },
  { x: 10.5, y: 9.9, k: 'down' }, { x: 12.8, y: 9.9, k: 'down' }, { x: 11.7, y: 10.6, k: 'down' },
  { x: 15.8, y: 9.5, k: 'down' }, { x: 16.9, y: 9.5, k: 'down' }, { x: 16.12, y: 11.0, k: 'pendant' }
];

export const VIEWS = {
  iso:     { label: 'منظور علوي 3D', pos: [23.6, 21.5, 22.2], target: [13.6, 0, 6.3], fov: 32, ceiling: false, roof: false },
  salon:   { label: 'غرفة الضيوف', pos: [13.95, 1.65, 9.0], target: [10.3, 0.75, 11.1], fov: 80, ceiling: true },
  living:  { label: 'الصالون الصغير', pos: [10.95, 1.6, 6.45], target: [13.4, 0.9, 8.0], fov: 80, ceiling: true },
  kitchen: { label: 'المطبخ', pos: [15.5, 1.6, 9.15], target: [17.4, 1.0, 11.5], fov: 76, ceiling: true },
  master:  { label: 'غرفة النوم الرئيسية', pos: [14.55, 1.6, 4.2], target: [16.3, 0.9, 0.8], fov: 76, ceiling: true },
  guest:   { label: 'غرفة النوم الثانية', pos: [13.35, 1.55, 4.7], target: [11.3, 0.95, 1.6], fov: 74, ceiling: true },
  bath:    { label: 'الحمام', pos: [16.0, 1.6, 5.25], target: [16.75, 0.9, 8.0], fov: 76, ceiling: true },
  entry:   { label: 'المدخل من باب السطح', pos: [6.2, 1.65, 8.3], target: [10.2, 1.25, 6.5], fov: 62, ceiling: true, roof: true },
  aerial:  { label: 'الدار من الخارج', pos: [-6, 12.5, 28.5], target: [9.6, -0.8, 5.5], fov: 36, ceiling: true, roof: true }
};

// ---------- Variant B (?v=b): the small living room opens onto the hall, no hall walls ----------
export const VARIANT = 'b';
if (VARIANT === 'b') {
  const del = id => WALLS.splice(WALLS.findIndex(w => w.id === id), 1);
  del('w6');                                                    // TV wall that hid the hall
  WALLS.find(w => w.id === 'w5').y0 = 8.27;                     // living / passage wall gone; kitchen / guest wall stays
  const liv = ROOMS.find(r => r.id === 'living');
  // living takes the old kitchen passage too; the hall keeps only its strip in front of the bedrooms
  liv.name = 'الصالون مفتوح على الممر'; liv.short = 'الصالون'; liv.rects = [[10.75, 6.24, 15.42, 8.27], [10.75, 8.27, 14.30, 8.70]];
  ROOMS.find(r => r.id === 'hall').rects = [[10.75, 5.12, 15.42, 6.24]];
  const tv = FURN.find(f => f.t === 'tvwall');
  Object.assign(tv, { x: 11.20, y: 5.12, w: 1.90, d: 0.30, face: '+y' }); // TV on the bedroom wall, facing the sofa
  FURN.push(
    { t: 'rug', x: 11.75, y: 6.15, w: 2.70, d: 2.00, color: 0xd9cfc0 },
    { t: 'roundcoffee', x: 12.65, y: 6.55, w: 0.90, d: 0.90 },
    { t: 'art', x: 12.20, y: 8.66, w: 1.80, d: 0.04, face: '-y', z0: 1.30, z1: 2.15, k: 1 }); // above the sofa
  VIEWS.living = { label: 'الصالون والممر', pos: [14.9, 1.6, 8.1], target: [11.4, 1.0, 5.4], fov: 80, ceiling: true };
}
