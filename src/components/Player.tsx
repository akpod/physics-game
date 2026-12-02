import { useFrame } from '@react-three/fiber';
import { useKeyboardControls, Box, Sphere, Capsule, Trail } from '@react-three/drei';
import { RigidBody, CapsuleCollider, useRapier, useBeforePhysicsStep } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import type { Collider, RigidBody as RawRigidBody } from '@dimforge/rapier3d-compat';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';
import { useMobileControls } from '../store/mobileControlsStore';
import { useTelemetryStore } from '../store/telemetryStore';
import { audioManager } from '../audio/AudioManager';
import { FALL_LIMIT_Y } from '../levels/levelData';

type Controls = 'forward' | 'backward' | 'left' | 'right' | 'jump' | 'run' | 'interact' | 'wave' | 'point';

const SCALE = 1.2;
const HALF_HEIGHT = SCALE * 0.7;   // capsule half segment
const RADIUS = SCALE * 0.3;
const FOOT_OFFSET = HALF_HEIGHT + RADIUS; // centre → bottom of capsule
export const PLAYER_MASS = 60;     // kg — an average student
const WALK = 6;                    // m/s
const SPRINT = 11;                 // m/s
const JUMP_SPEED = 8.5;            // m/s → h = v²/2g ≈ 3.7 m
const TURN_RATE = 3;               // rad/s
const MAX_LIFT_MASS = 25;          // kg — heavier objects can only be pushed

// Reused temporaries (avoid allocating every frame)
const tmpVec = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

const pickableMass = (body: RawRigidBody) => {
  const data = body.userData as { pickable?: boolean } | undefined;
  if ((body.userData as { noPickup?: boolean } | undefined)?.noPickup) return Infinity;
  return body.isDynamic() && (data?.pickable || body.mass() <= MAX_LIFT_MASS) ? body.mass() : Infinity;
};

export default function Player({ position = [0, 2, 0] }: { position?: [number, number, number] }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const visualRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);

  const [subscribeKeys, getKeys] = useKeyboardControls<Controls>();
  const { rapier, world } = useRapier();

  const heading = useRef(Math.PI); // facing -Z (forward into every level)
  const camPos = useRef(new THREE.Vector3(position[0], position[1] + 4, position[2] + 8));
  const camTarget = useRef(new THREE.Vector3(...position));
  const grabbed = useRef<RawRigidBody | null>(null);
  const interactWas = useRef(false);
  const jumpCooldown = useRef(0);
  const appliedGravity = useRef(1);

  const spawn = position;

  // Remember key *presses* so a quick tap is never lost between physics steps (jump/interact buffer).
  const jumpPressedAt = useRef(-1);
  const interactQueued = useRef(false);
  const coyote = useRef(0);
  useEffect(() => {
    const now = () => performance.now();
    const a = subscribeKeys(s => s.jump, (down) => { if (down) jumpPressedAt.current = now(); });
    const b = subscribeKeys(s => s.interact, (down) => { if (down) interactQueued.current = true; });
    const c = useMobileControls.subscribe((m, prev) => {
      if (m.jump && !prev.jump) jumpPressedAt.current = now();
      if (m.interact && !prev.interact) interactQueued.current = true;
    });
    return () => { a(); b(); c(); };
  }, [subscribeKeys]);

  // Development-only hooks used by the automated play-tests.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as Record<string, unknown>;
    w.__player = bodyRef.current;
    w.__world = world;
  }, [world]);

  const respawn = (body: RapierRigidBody) => {
    releaseGrab(false);
    body.setTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    heading.current = Math.PI;
    useGameStore.getState().setGravityScale(1);
    audioManager.playRespawn();
  };

  const releaseGrab = (throwIt: boolean) => {
    const g = grabbed.current;
    grabbed.current = null;
    if (!g || !bodyRef.current) return;
    try {
      g.setBodyType(rapier.RigidBodyType.Dynamic, true);
      if (throwIt) {
        const v = bodyRef.current.linvel();
        g.setLinvel({
          x: v.x + Math.sin(heading.current) * 3,
          y: Math.max(v.y, 0) + 2,
          z: v.z + Math.cos(heading.current) * 3,
        }, true);
      }
    } catch { /* body was removed with the level */ }
    audioManager.playDrop();
  };

  // Shared between the physics step (movement) and the render frame (animation/camera).
  const sim = useRef({ moveSpeed: 0, running: false, grounded: false, mu: 0.5 });

  const readInput = () => {
    if (useGameStore.getState().paused) return null;
    const k = getKeys();
    const m = useMobileControls.getState();
    return {
      forward: k.forward || m.forward,
      backward: k.backward || m.backward,
      left: k.left || m.left,
      right: k.right || m.right,
      jump: k.jump || m.jump,
      run: k.run || m.run,
      interact: k.interact || m.interact,
      wave: k.wave,
      point: k.point,
    };
  };

  // ---- Movement runs inside the fixed physics step: same result at 20 FPS or 144 FPS ----
  useBeforePhysicsStep((w) => {
    const body = bodyRef.current;
    if (!body) return;
    const dt = w.timestep;
    const { gravityScale } = useGameStore.getState();
    if (appliedGravity.current !== gravityScale) {
      body.setGravityScale(gravityScale, true);
      appliedGravity.current = gravityScale;
    }

    const pos = body.translation();
    if (pos.y < FALL_LIMIT_Y) { respawn(body); return; }
    const vel = body.linvel();
    const input = readInput();

    // Ground check: cast a ray down from the capsule centre.
    const ray = new rapier.Ray({ x: pos.x, y: pos.y, z: pos.z }, { x: 0, y: -1, z: 0 });
    const hit = w.castRay(ray, FOOT_OFFSET + 0.15, true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, body,
      (c: Collider) => c.parent()?.handle !== grabbed.current?.handle);
    const grounded = !!hit;
    const mu = hit ? hit.collider.friction() : 0;

    // Velocity of whatever we stand on (moving platforms carry the player — relative velocity!).
    let gvx = 0, gvz = 0;
    const ground = hit?.collider.parent();
    if (ground && !ground.isFixed()) {
      const data = ground.userData as { vx?: number; vz?: number } | undefined;
      if (data && typeof data.vx === 'number') { gvx = data.vx; gvz = data.vz ?? 0; }
      else { const gv = ground.linvel(); gvx = gv.x; gvz = gv.z; }
    }

    let moveSpeed = 0;
    if (input) {
      if (input.left) heading.current += dt * TURN_RATE;
      if (input.right) heading.current -= dt * TURN_RATE;
      const top = input.run ? SPRINT : WALK;
      if (input.forward) moveSpeed = top;
      if (input.backward) moveSpeed = -top * 0.6;
    }
    // Very high friction (sand) makes walking slow.
    if (grounded && mu > 1.5) moveSpeed *= 0.45;

    // Relative velocity of the player with respect to the ground under it.
    let rvx = vel.x - gvx, rvz = vel.z - gvz;
    const tx = Math.sin(heading.current) * moveSpeed;
    const tz = Math.cos(heading.current) * moveSpeed;

    // Feet can only push as hard as static friction allows: a_max ≈ μ·g (scaled for game feel).
    // Without input, kinetic friction slows you down at a = μ·g — on ice (μ≈0) you keep sliding.
    const g = 9.81 * gravityScale;
    let accel: number;
    if (!grounded) accel = moveSpeed !== 0 ? 5 : 1.5;               // a little air control + air drag
    else if (moveSpeed !== 0) accel = Math.max(0.6, Math.min(mu, 1.2) * 2.2 * 9.81);
    else accel = mu * 2 * g;
    const dvx = tx - rvx, dvz = tz - rvz;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 1e-4 && accel > 0) {
      const step = Math.min(dv, accel * dt);
      rvx += (dvx / dv) * step;
      rvz += (dvz / dv) * step;
    }

    // Jump
    let vy = vel.y;
    jumpCooldown.current = Math.max(0, jumpCooldown.current - dt);
    coyote.current = grounded ? 0.12 : Math.max(0, coyote.current - dt); // small grace after leaving an edge
    const buffered = performance.now() - jumpPressedAt.current < 180;
    if (input && (input.jump || buffered) && coyote.current > 0 && jumpCooldown.current === 0 && vel.y < 1.5) {
      vy = JUMP_SPEED;
      jumpCooldown.current = 0.25;
      coyote.current = 0;
      jumpPressedAt.current = -1;
      audioManager.playJumpSound();
    }
    body.setLinvel({ x: rvx + gvx, y: vy, z: rvz + gvz }, true);

    sim.current = { moveSpeed, running: !!input?.run && moveSpeed !== 0, grounded, mu };
  });

  useFrame((state, rawDelta) => {
    const body = bodyRef.current;
    const visual = visualRef.current;
    if (!body || !visual) return;
    const delta = Math.min(rawDelta, 0.05);
    const { gravityScale } = useGameStore.getState();
    const pos = body.translation();
    const vel = body.linvel();
    const input = readInput();
    const { moveSpeed, grounded, mu } = sim.current;

    // ---- Pick up / drop (E) ----
    const interact = !!input?.interact;
    const pressed = (interact && !interactWas.current) || interactQueued.current;
    interactQueued.current = false;
    if (pressed && input) {
      if (grabbed.current) {
        releaseGrab(true);
      } else {
        const probe = {
          x: pos.x + Math.sin(heading.current) * 1.3,
          y: pos.y,
          z: pos.z + Math.cos(heading.current) * 1.3,
        };
        let best: RawRigidBody | null = null;
        let bestMass = Infinity;
        world.intersectionsWithShape(probe, { x: 0, y: 0, z: 0, w: 1 }, new rapier.Ball(1.4), (c: Collider) => {
          const rb = c.parent();
          if (rb) {
            const mm = pickableMass(rb);
            if (mm < bestMass) { best = rb; bestMass = mm; }
          }
          return true;
        }, rapier.QueryFilterFlags.EXCLUDE_FIXED | rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, body);
        if (best) {
          grabbed.current = best;
          (best as RawRigidBody).setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
          audioManager.playPickup();
        }
      }
    }
    interactWas.current = interact;

    if (grabbed.current) {
      try {
        tmpEuler.set(0, heading.current, 0);
        tmpQuat.setFromEuler(tmpEuler);
        grabbed.current.setNextKinematicTranslation({
          x: pos.x + Math.sin(heading.current) * 1.4,
          y: pos.y + 1.0,
          z: pos.z + Math.cos(heading.current) * 1.4,
        });
        grabbed.current.setNextKinematicRotation(tmpQuat);
      } catch { grabbed.current = null; }
    }

    // ---- Animation ----
    const t = state.clock.getElapsedTime();
    const moving = moveSpeed !== 0;
    const running = moving && !!input?.run;
    const swing = moving ? Math.sin(t * (running ? 18 : 11)) * (running ? 0.8 : 0.45) : 0;
    const ease = (cur: number, target: number) => THREE.MathUtils.lerp(cur, target, Math.min(1, delta * 12));

    visual.rotation.x = ease(visual.rotation.x, running ? 0.25 : moving ? 0.1 : 0);
    visual.rotation.y = heading.current;

    // Limbs: [rotation.x, rotation.z]; walking swing is applied directly, poses are eased in.
    let lArm: [number, number] = [swing, 0];
    let rArm: [number, number] = [-swing, 0];
    if (grabbed.current) { lArm = [-1.5, 0]; rArm = [-1.5, 0]; }
    if (input?.point) rArm = [-Math.PI / 2, 0];
    if (input?.wave) rArm = [Math.sin(t * 10) * 0.5, -2.0];
    const pose = (ref: React.RefObject<THREE.Group | null>, [rx, rz]: [number, number], direct: boolean) => {
      if (!ref.current) return;
      ref.current.rotation.x = direct ? rx : ease(ref.current.rotation.x, rx);
      ref.current.rotation.z = ease(ref.current.rotation.z, rz);
    };
    const walking = moving && grounded;
    pose(leftArmRef, lArm, walking && !grabbed.current);
    pose(rightArmRef, rArm, walking && !grabbed.current && !input?.point && !input?.wave);
    pose(leftLegRef, [grounded ? -swing : 0.4, 0], walking);
    pose(rightLegRef, [grounded ? swing : -0.2, 0], walking);

    // ---- Third-person camera ----
    const player = tmpVec.set(pos.x, pos.y, pos.z);
    const offset = new THREE.Vector3(0, 4, running ? -10 : -8).applyAxisAngle(UP, heading.current);
    camPos.current.lerp(player.clone().add(offset), Math.min(1, delta * 5));
    camTarget.current.lerp(player.clone().add(new THREE.Vector3(0, 1.5, 0)), Math.min(1, delta * 6));
    state.camera.position.copy(camPos.current);
    state.camera.lookAt(camTarget.current);
    // speed kick: widen the field of view while sprinting
    const cam = state.camera as THREE.PerspectiveCamera;
    const fovTarget = running ? 66 : 55;
    if (Math.abs(cam.fov - fovTarget) > 0.05) { cam.fov = THREE.MathUtils.lerp(cam.fov, fovTarget, Math.min(1, delta * 4)); cam.updateProjectionMatrix(); }

    // ---- Telemetry ----
    const speed = Math.hypot(vel.x, vel.z);
    const deg = THREE.MathUtils.euclideanModulo(((Math.PI - heading.current) * 180) / Math.PI, 360);
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    useTelemetryStore.setState({
      velocity: speed,
      verticalVelocity: vel.y,
      height: pos.y,
      direction: dirs[Math.round(deg / 45) % 8],
      friction: grounded ? mu : null,
      gravity: 9.81 * gravityScale,
      x: pos.x,
      z: pos.z,
    });
  });

  const skin = '#5C3A21';
  const shirt = '#009A44';
  const pants = '#FED100';
  const shoes = '#EF3340';

  return (
    <RigidBody
      ref={bodyRef}
      name="player"
      position={position}
      restitution={0}
      enabledRotations={[false, false, false]}
      colliders={false}
      ccd
      canSleep={false}
    >
      <CapsuleCollider args={[HALF_HEIGHT, RADIUS]} mass={PLAYER_MASS} friction={0} frictionCombineRule={1 as never} />
      {/* golden motion trail (collapses to nothing when standing still) */}
      <Trail width={1.1} length={5} color="#FEDD00" attenuation={(w) => w * w} decay={2}>
        <mesh position={[0, -0.2, 0]}><sphereGeometry args={[0.01]} /><meshBasicMaterial visible={false} /></mesh>
      </Trail>
      <group ref={visualRef} scale={SCALE} position={[0, -FOOT_OFFSET + 0.375 * SCALE, 0]}>
        <group>
          <Sphere args={[0.25, 24, 24]} position={[0, 1.4, 0]} castShadow>
            <meshStandardMaterial color={skin} roughness={0.4} />
          </Sphere>
          {/* eyes so you can see where the player is facing */}
          <Sphere args={[0.04, 8, 8]} position={[-0.09, 1.45, 0.22]}><meshBasicMaterial color="white" /></Sphere>
          <Sphere args={[0.04, 8, 8]} position={[0.09, 1.45, 0.22]}><meshBasicMaterial color="white" /></Sphere>
          <Capsule args={[0.08, 0.1]} position={[0, 1.15, 0]} castShadow>
            <meshStandardMaterial color={skin} roughness={0.4} />
          </Capsule>
          <Box args={[0.55, 0.6, 0.3]} position={[0, 0.8, 0]} castShadow>
            <meshStandardMaterial color={shirt} roughness={0.8} />
          </Box>
          {[{ ref: leftArmRef, x: -0.35, tilt: 0.15 }, { ref: rightArmRef, x: 0.35, tilt: -0.15 }].map(({ ref, x, tilt }) => (
            <group key={x} ref={ref} position={[x, 1.1, 0]}>
              <group position={[0, -0.3, 0]} rotation={[0, 0, tilt]}>
                <Capsule args={[0.1, 0.3]} position={[0, -0.2, 0]} castShadow><meshStandardMaterial color={shirt} /></Capsule>
                <Capsule args={[0.09, 0.3]} position={[0, -0.6, 0]} castShadow><meshStandardMaterial color={skin} /></Capsule>
                <Sphere args={[0.11, 12, 12]} position={[0, -0.85, 0]} castShadow><meshStandardMaterial color={skin} /></Sphere>
              </group>
            </group>
          ))}
          <Box args={[0.55, 0.2, 0.3]} position={[0, 0.4, 0]} castShadow>
            <meshStandardMaterial color={pants} />
          </Box>
          {[{ ref: leftLegRef, x: -0.15 }, { ref: rightLegRef, x: 0.15 }].map(({ ref, x }) => (
            <group key={x} ref={ref} position={[x, 0.35, 0]}>
              <group position={[0, -0.35, 0]}>
                <Capsule args={[0.12, 0.4]} castShadow><meshStandardMaterial color={pants} /></Capsule>
                <Box args={[0.15, 0.15, 0.25]} position={[0, -0.3, 0.05]} castShadow><meshStandardMaterial color={shoes} /></Box>
              </group>
            </group>
          ))}
        </group>
      </group>
    </RigidBody>
  );
}
