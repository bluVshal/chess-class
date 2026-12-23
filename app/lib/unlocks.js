// Everything in the locker. `at` is the peak game rating that unlocks it.
export const CATALOG = {
  board: [
    { id: 'vinyl', name: 'Tournament vinyl', at: 0, note: 'Green roll-up mat, straight from the club cupboard' },
    { id: 'navy', name: 'Navy vinyl', at: 450, note: 'The same mat, in blue' },
    { id: 'maple', name: 'Maple and walnut', at: 700, note: 'Real wood grain with a walnut frame' },
    { id: 'rosewood', name: 'Rosewood', at: 1000, note: 'Deep red timber, polished' },
    { id: 'marble', name: 'Marble', at: 1300, note: 'White and green stone with natural veins' },
    { id: 'slate', name: 'Slate and brass', at: 1650, note: 'Dark stone in a brass frame' },
    { id: 'glass', name: 'Frosted glass', at: 2000, note: 'Clear and frosted squares' },
  ],
  pieces: [
    { id: 'plastic', name: 'Club plastic', at: 0, note: 'Weighted Staunton pieces' },
    { id: 'boxwood', name: 'Boxwood and ebony', at: 600, note: 'Turned wood, Staunton shape' },
    { id: 'modern', name: 'Modern', at: 850, note: 'Clean cones and spheres' },
    { id: 'stone', name: 'Carved stone', at: 1150, note: 'Heavy, matte and cool to the touch' },
    { id: 'metal', name: 'Brass and steel', at: 1500, note: 'Machined metal with a real shine' },
    { id: 'crystal', name: 'Cut crystal', at: 1850, note: 'Faceted and translucent' },
  ],
  backdrop: [
    { id: 'hall', name: 'Playing hall', at: 0, note: 'Quiet light, empty tables' },
    { id: 'dusk', name: 'Park at dusk', at: 550, note: 'Trees and a low sun' },
    { id: 'library', name: 'Library', at: 800, note: 'Shelves on every side' },
    { id: 'alps', name: 'Alpine morning', at: 1100, note: 'Snowy peaks above the cloud' },
    { id: 'aurora', name: 'Northern lights', at: 1450, note: 'A green sky over dark hills' },
    { id: 'orbit', name: 'Orbit', at: 1900, note: 'Chess with a view of the planet' },
  ],
};

export const KINDS = { board: 'Boards', pieces: 'Pieces', backdrop: 'Backgrounds' };
export const ALL = Object.entries(CATALOG).flatMap(([kind, items]) => items.map((i) => ({ ...i, kind })));

export const isUnlocked = (item, peak) => peak >= item.at;
export const newlyUnlocked = (oldPeak, newPeak) => ALL.filter((i) => i.at > oldPeak && i.at <= newPeak);
export const nextUnlock = (peak) => ALL.filter((i) => i.at > peak).sort((a, b) => a.at - b.at)[0];
