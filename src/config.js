// Single source of truth for architectural dimensions & collision logic (meters)
// Coordinate system: +X East (right), +Y Up, +Z South (front/stairs), -Z North (courtyard garden)

export const HOUSE = {
  // Ground footprint
  minX: -6.5,
  maxX: 6.5,
  minZ: -4.2, // courtyard window line
  maxZ: 6.2,  // south exterior wall behind curved staircase

  // Exterior Front Doorstep / Entry Porch (South-West foyer opening — generous, snag-free pass-through!)
  porch: {
    minX: -5.85,
    maxX: -2.55,
    minZ: 5.1,   // overlaps deep into interior foyer for zero threshold snag
    maxZ: 9.25,
    doorMinX: -4.85,
    doorMaxX: -3.45,
  },

  // Heights
  groundY: 0.0,
  groundCeilY: 3.16,
  slabThick: 0.26,
  firstFloorY: 3.42, // exact top of upper floor slab (18 risers x 0.19m)
  firstCeilY: 6.42,

  // Player
  eyeHeight: 1.64,
  playerRadius: 0.34,

  // Rounded / Curved Floating Oak Staircase Rotunda
  // Sweeps 180° counter-clockwise from West (θ = π, ground floor) through South (θ = π/2) to East (θ = 0, upper floor landing)
  stair: {
    cx: 0.0,
    cz: 2.8,
    rIn: 1.15,    // vertical oak slat inner screen radius
    rOut: 2.55,   // floating tread outer edge
    rWall: 2.66,  // curved limewash outer plaster wall
    steps: 18,
    get riser() {
      return 3.42 / this.steps; // 0.19m exactly
    },
    portraitAngle: Math.PI * 0.56, // centered on curved south wall facing climbing walker
  },

  // First-floor rooms
  // Upper Gallery Landing connects stair top (x: 1.15..2.55, z: 2.8) to Bedroom doorway
  upperGallery: {
    minX: 0.2,
    maxX: 3.6,
    minZ: 0.6,
    maxZ: 2.85,
  },
  bedroom: {
    minX: -6.5,
    maxX: 0.4,
    minZ: -4.2,
    maxZ: 2.85,
    // Open doorway on East wall between Bedroom & Upper Gallery
    doorMinZ: 1.0,
    doorMaxZ: 2.45,
  },
};

// Static solid AABBs for ground-floor furniture & exterior boundaries
export const GROUND_COLLIDERS = [
  // Living room oatmeal linen sofa (facing West straight toward OLED TV at x=-6.44, z=1.2)
  { minX: -3.78, maxX: -2.68, minZ: -0.45, maxZ: 2.85 },
  // Credenza against West wall
  { minX: -6.45, maxX: -5.75, minZ: -0.35, maxZ: 2.75 },
  // Potted olive tree planter
  { minX: -5.75, maxX: -4.95, minZ: -3.55, maxZ: -2.75 },
  // Kitchen waterfall marble island
  { minX: 1.95, maxX: 4.55, minZ: -2.05, maxZ: -0.85 },
  // Kitchen east cabinetry wall
  { minX: 5.65, maxX: 6.45, minZ: -3.95, maxZ: 1.35 },
  // Oak bench with clickable "Our Diary" book (clean gap between sofa & staircase entry)
  { minX: -2.58, maxX: -1.72, minZ: 1.32, maxZ: 1.78 },
  // Tall oak built-in foyer closet (staircase 2.png left flank)
  { minX: -6.45, maxX: -5.72, minZ: 3.72, maxZ: 5.28 },
  // Living <-> Kitchen half-wall marble countertop divider
  { minX: -0.32, maxX: 0.34, minZ: -3.22, maxZ: 0.38 },
];

export const UPPER_COLLIDERS = [
  // Platform bed
  { minX: -2.05, maxX: 0.35, minZ: -2.15, maxZ: -0.15 },
  // Oak wardrobe along Bedroom North-East corner
  { minX: -1.85, maxX: 0.35, minZ: -4.15, maxZ: -3.45 },
  // Bench at foot of bed
  { minX: -2.95, maxX: -2.45, minZ: -1.85, maxZ: -0.45 },
];

function insideBox(x, z, b, pad = 0) {
  return (
    x >= b.minX - pad &&
    x <= b.maxX + pad &&
    z >= b.minZ - pad &&
    z <= b.maxZ + pad
  );
}

// Compute exact walkable floor elevation, stair step index, and room label
export function evaluateWalkable(x, z, currentFloorY) {
  const s = HOUSE.stair;
  const dx = x - s.cx;
  const dz = z - s.cz;
  const dist = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx); // ∈ (-π, π]; south half is (0, π)

  const onStairBand = dz >= -0.35 && dist >= s.rIn - 0.05 && dist <= s.rOut + 0.08;
  // Normalize angle smoothly for entrance (slightly past π) and exit (slightly past 0)
  let t = null;
  if (onStairBand) {
    if (angle >= 0 && angle <= Math.PI) {
      t = (Math.PI - angle) / Math.PI; // 0 at West bottom -> 1 at East top
    } else if (dz < 0 && dz >= -0.35) {
      if (dx < 0) t = 0; // just stepping onto tread 1
      else t = 1;        // just stepping off tread 18 onto upper gallery
    }
  }

  // Determine whether player is physically on the curved staircase
  if (t !== null) {
    const stairY = t * HOUSE.firstFloorY;
    // Allow boarding from ground near bottom (t < 0.25) or from upper floor near top (t > 0.72), or continuing if already close vertically
    const nearVertical = Math.abs(currentFloorY - stairY) <= 0.72;
    if (nearVertical) {
      const stepIdx = Math.max(1, Math.min(s.steps, Math.floor(t * s.steps) + 1));
      return {
        valid: true,
        floorY: stairY,
        onStair: true,
        stepIndex: stepIdx,
        room: 'Curved Staircase',
      };
    }
  }

  // First-floor walkable regions (only if already near upper level)
  if (currentFloorY >= HOUSE.firstFloorY - 0.9) {
    const inGallery = insideBox(x, z, HOUSE.upperGallery);
    const inBedroom = insideBox(x, z, HOUSE.bedroom);
    if (inGallery || inBedroom) {
      // Prevent walking through Bedroom East divider wall except through the doorway
      const room = inBedroom ? 'First-Floor Bedroom' : 'Upper Gallery';
      return {
        valid: true,
        floorY: HOUSE.firstFloorY,
        onStair: false,
        stepIndex: 0,
        room,
      };
    }
    return { valid: false };
  }

  // Ground-floor exterior Front Doorstep / Entry Porch & smooth walk-through doorway
  const p = HOUSE.porch;
  if (insideBox(x, z, p) && z >= HOUSE.maxZ - 0.85) {
    // Frame clearance ONLY right inside the wall thickness (z: 6.02 .. 6.46)
    const inWall = z >= HOUSE.maxZ - 0.18 && z <= HOUSE.maxZ + 0.26;
    if (inWall && (x < p.doorMinX + 0.08 || x > p.doorMaxX - 0.08)) {
      return { valid: false };
    }
    const isOutside = z > HOUSE.maxZ + 0.22;
    return {
      valid: true,
      floorY: isOutside ? -0.06 : HOUSE.groundY,
      onStair: false,
      stepIndex: 0,
      room: isOutside ? 'Front Doorstep' : 'Entry Foyer',
    };
  }

  // Ground-floor East Collector Wing doorway (connects House -> Vestibule -> Grand Image Museum & Garage)
  if (x > HOUSE.maxX - 0.42 && x <= 18.35 && z >= -6.0 && z <= 9.95) {
    // Threshold straight through East wall portal (z ∈ [1.88, 3.82])
    if (x < HOUSE.maxX + 0.32) {
      if (z >= 1.88 && z <= 3.82) {
        return { valid: true, floorY: HOUSE.groundY, onStair: false, stepIndex: 0, room: 'Gallery Vestibule' };
      }
      return { valid: false };
    }
    // Connector vestibule between Museum (North) and Garage (South)
    if (z >= 1.45 && z <= 3.95 && x <= 14.38) {
      return { valid: true, floorY: HOUSE.groundY, onStair: false, stepIndex: 0, room: 'Gallery Vestibule' };
    }
    // Grand Expanded Image Museum (x ∈ [6.9, 18.35], z ∈ [-6.0, 1.45], portal x ∈ [8.85, 12.15] at z ≈ 1.4)
    if (z < 1.45 && z >= -6.0 && x >= 6.9) {
      if (z > 1.05 && (x < 8.85 || x > 12.15)) return { valid: false };
      return { valid: true, floorY: HOUSE.groundY, onStair: false, stepIndex: 0, room: 'Image Museum' };
    }
    // 2-Vehicle Collector Garage (South side, x ∈ [6.9, 14.38], portal x ∈ [9.35, 11.65] at z ≈ 4.0)
    if (z > 3.95 && z <= 9.95 && x >= 6.9 && x <= 14.38) {
      if (z < 4.32 && (x < 9.35 || x > 11.65)) return { valid: false };
      return { valid: true, floorY: HOUSE.groundY, onStair: false, stepIndex: 0, room: 'Garage (i20 & NS200)' };
    }
  }

  // Ground-floor walkable region
  if (x < HOUSE.minX + 0.42 || x > HOUSE.maxX - 0.42 || z < HOUSE.minZ + 0.42 || z > HOUSE.maxZ - 0.45) {
    return { valid: false };
  }
  // Keep out of inner hollow curved slat core
  if (dz >= -0.08 && dist < s.rIn + 0.18) {
    return { valid: false };
  }
  // Keep inside curved outer staircase plaster wall when walking behind/into rotunda
  if (dz >= 0.0 && dist > s.rOut - 0.02 && dist < s.rWall + 0.42) {
    return { valid: false };
  }

  // Determine ground-floor room name
  let room = 'Living Room';
  if (dz > 0.3 && dist <= s.rWall + 0.6) {
    room = 'Staircase Foyer';
  } else if (x > 0.3) {
    room = 'Kitchen';
  }
  return {
    valid: true,
    floorY: HOUSE.groundY,
    onStair: false,
    stepIndex: 0,
    room,
  };
}

// Check horizontal collision against furniture & internal divider walls (including closed Bedroom Door!)
export function isBlocked(nextX, nextZ, prevX, prevZ, floorY, bedroomDoorOpen = true) {
  const pad = HOUSE.playerRadius;

  // Ground floor furniture (+ Museum bench/plinth & Garage vehicles/tool cabinet)
  if (floorY < 1.2) {
    for (const c of GROUND_COLLIDERS) {
      if (insideBox(nextX, nextZ, c, pad)) return true;
    }
    const wingColliders = [
      { minX: 9.15, maxX: 11.65, minZ: -2.76, maxZ: -2.04 }, // Museum travertine bench 1
      { minX: 13.35, maxX: 15.85, minZ: -2.76, maxZ: -2.04 }, // Museum travertine bench 2
      { minX: 17.32, maxX: 17.98, minZ: -5.68, maxZ: -5.02 }, // Museum amphora plinth
      { minX: 17.32, maxX: 17.98, minZ: 0.32, maxZ: 0.98 },   // Museum sculpture plinth
      { minX: 8.05, maxX: 9.95, minZ: 5.15, maxZ: 9.25 },     // Hyundai i20
      { minX: 12.15, maxX: 13.05, minZ: 6.18, maxZ: 8.22 },   // Bajaj Pulsar NS200
      { minX: 13.8, maxX: 14.48, minZ: 4.55, maxZ: 5.95 },    // Garage rolling tool cabinet
    ];
    for (const c of wingColliders) {
      if (insideBox(nextX, nextZ, c, pad * 0.72)) return true;
    }
    return false;
  }

  // Upper floor furniture & Bedroom/Gallery wall + hinged oak Bedroom Door check
  if (floorY >= HOUSE.firstFloorY - 0.7) {
    for (const c of UPPER_COLLIDERS) {
      if (insideBox(nextX, nextZ, c, pad)) return true;
    }
    const wallX = HOUSE.bedroom.maxX;
    const crossing =
      (prevX < wallX - pad && nextX >= wallX - pad) ||
      (prevX > wallX + pad && nextX <= wallX + pad) ||
      Math.abs(nextX - wallX) < pad * 0.65;
    if (crossing && nextZ < HOUSE.bedroom.maxZ) {
      const inDoor = nextZ >= HOUSE.bedroom.doorMinZ + 0.15 && nextZ <= HOUSE.bedroom.doorMaxZ - 0.15;
      // Block doorway physically whenever the hinged oak bedroom door is closed!
      if (!inDoor || !bedroomDoorOpen) return true;
    }
  }
  return false;
}

export const ROOM_PRESETS = {
  doorstep: {
    pos: [-4.15, -0.06 + HOUSE.eyeHeight, 7.85],
    yaw: 0.0,   // looking straight North (-Z) through the open pivot oak front door into the home!
    pitch: -0.02,
  },
  living: {
    pos: [-1.15, HOUSE.groundY + HOUSE.eyeHeight, -2.55],
    yaw: Math.PI * 0.38,
    pitch: -0.04,
  },
  kitchen: {
    pos: [0.45, HOUSE.groundY + HOUSE.eyeHeight, 0.95],
    yaw: -Math.PI * 0.24,
    pitch: -0.05,
  },
  stairs: {
    pos: [-1.85, HOUSE.groundY + HOUSE.eyeHeight, 1.45],
    yaw: Math.PI * 0.98,
    pitch: 0.1,
  },
  bedroom: {
    pos: [1.45, HOUSE.firstFloorY + HOUSE.eyeHeight, 1.72],
    yaw: Math.PI * 0.5, // faces straight West at the hinged oak bedroom door!
    pitch: -0.04,
  },
  museum: {
    pos: [10.5, HOUSE.groundY + HOUSE.eyeHeight, 0.85],
    yaw: -0.24, // angled down the expanded 12m gallery across both benches & 5 hero works!
    pitch: -0.02,
  },
  garage: {
    pos: [10.75, HOUSE.groundY + HOUSE.eyeHeight, 4.55],
    yaw: Math.PI, // looking South straight at the Hyundai i20 & Bajaj Pulsar NS200!
    pitch: -0.06,
  },
};
