import {
  AVATAR_RADIUS,
  CHAIR_SLOTS,
  ROOM_BOUNDS,
  ROOM_OBSTACLES,
} from '../data/seed';
import type { RoomMember, Vec2 } from '../types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Single source of truth for room collision physics.
 * Used identically by BOTH Zustand store actions (WASD / click targets)
 * AND the 60fps Three.js movement loop so avatars can NEVER pass through
 * the table, podium, credenza, plants, balloon, chairs, or other people.
 */
export function resolveRoomCollisions(
  pos: Vec2,
  members: RoomMember[],
  selfId: string,
  ignoreChairId?: string | null
): Vec2 {
  let x = clamp(pos.x, ROOM_BOUNDS.minX, ROOM_BOUNDS.maxX);
  let z = clamp(pos.z, ROOM_BOUNDS.minZ, ROOM_BOUNDS.maxZ);

  // Multiple relaxation iterations guarantee clean sliding without corner tunneling
  for (let pass = 0; pass < 4; pass++) {
    for (const obs of ROOM_OBSTACLES) {
      if (obs.kind === 'box') {
        const dx = x - obs.x;
        const dz = z - obs.z;
        const padX = obs.halfX + AVATAR_RADIUS;
        const padZ = obs.halfZ + AVATAR_RADIUS;
        if (Math.abs(dx) < padX && Math.abs(dz) < padZ) {
          const pushX = padX - Math.abs(dx);
          const pushZ = padZ - Math.abs(dz);
          if (pushX < pushZ) {
            x = obs.x + Math.sign(dx || 1) * padX;
          } else {
            z = obs.z + Math.sign(dz || 1) * padZ;
          }
        }
      } else {
        const dx = x - obs.x;
        const dz = z - obs.z;
        const dist = Math.hypot(dx, dz);
        const minDist = obs.radius + AVATAR_RADIUS;
        if (dist < minDist) {
          const nx = dist > 0.0001 ? dx / dist : 1;
          const nz = dist > 0.0001 ? dz / dist : 0;
          x = obs.x + nx * minDist;
          z = obs.z + nz * minDist;
        }
      }
    }

    // Chair collisions (only skip the chair this person is explicitly seated in)
    for (const chair of CHAIR_SLOTS) {
      if (chair.id === ignoreChairId) continue;
      const dx = x - chair.position.x;
      const dz = z - chair.position.z;
      const dist = Math.hypot(dx, dz);
      const minDist = 0.42 + AVATAR_RADIUS * 0.65;
      if (dist < minDist) {
        const nx = dist > 0.0001 ? dx / dist : 1;
        const nz = dist > 0.0001 ? dz / dist : 0;
        x = chair.position.x + nx * minDist;
        z = chair.position.z + nz * minDist;
      }
    }

    // Person-to-person collisions
    const minPersonDist = AVATAR_RADIUS * 2.05;
    for (const other of members) {
      if (other.id === selfId || !other.isOnline) continue;
      const dx = x - other.position.x;
      const dz = z - other.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minPersonDist) {
        const nx = dist > 0.0001 ? dx / dist : 1;
        const nz = dist > 0.0001 ? dz / dist : 0;
        x = other.position.x + nx * minPersonDist;
        z = other.position.z + nz * minPersonDist;
      }
    }

    x = clamp(x, ROOM_BOUNDS.minX, ROOM_BOUNDS.maxX);
    z = clamp(z, ROOM_BOUNDS.minZ, ROOM_BOUNDS.maxZ);
  }

  return { x, z };
}
