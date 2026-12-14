import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { dataDirFor, launch, prepare, requireBuild, seed } from "./game.mjs";

requireBuild();
const dataDir = dataDirFor(`swimmer-checks-${process.pid}`);
const errors = [];

async function check(id, viaPortrait = false) {
  prepare(dataDir);
  seed(dataDir, { player: "Pip", level: 2 });
  const { app, page } = await launch({ dataDir, player: "Pip", speed: 6, onError: (error) => errors.push(error) });
  try {
    if (viaPortrait) {
      await page.locator(`[data-animal="${id}"]`).click();
    } else {
      assert(await page.evaluate((id) => {
        if (id === "plesiosaurus") {
          // A real point on its patrol from which the greeting used to put its chest inside a boulder.
          const swimmer = window.dinogarten.world.neighbours.find((n) => n.id === id).dino;
          swimmer.root.position.set(-25.05543, -8.53923, -102.61346);
          swimmer.heading = -4.59323;
          swimmer.speed = 2.6;
          swimmer.time = 22.88;
          swimmer.turning = -0.07917;
        }
        return window.dinogarten.meet(id);
      }, id));
    }
    await page.waitForFunction((id) => window.dinogarten.state().meeting === id, id, { timeout: 90000 });
    await page.locator(".lesson :is([data-right],[data-type],[data-egg])").first().waitFor();
    await page.waitForTimeout(1600); // Allow the camera to settle after the name card shrinks.
    await page.evaluate((id) => {
      const world = window.dinogarten.world;
      const { camera, player, scene, reef } = world;
      const swimmer = world.neighbours.find((n) => n.id === id).dino;
      // Test the rendered meshes independently of the camera's approximate clearance calculation.
      const rocks = reef.filter((rock) => rock.top !== undefined);
      const meshes = [];
      scene.traverse((mesh) => {
        if (mesh.isMesh && rocks.some((r) => r.x === mesh.position.x && r.z === mesh.position.z)) meshes.push(mesh);
      });
      if (!rocks.length || meshes.length !== rocks.length) throw new Error("Could not locate all reef boulders");
      const points = {
        face: swimmer.root.localToWorld(swimmer.face.clone()),
        chest: swimmer.root.position,
        tail: swimmer.root.localToWorld(swimmer.tail.clone()),
        player: player.root.position.clone().setY(player.root.position.y + 0.8 * player.height)
      };
      const Raycaster = world.raycaster.constructor;
      for (const [part, point] of Object.entries(points)) {
        const { x, y, z } = point.clone().project(camera);
        if (!(Math.abs(x) < 0.98 && Math.abs(y) < 0.98 && Math.abs(z) < 1)) {
          throw new Error(`${id} · ${part} outside the frame at (${x}, ${y}, ${z})`);
        }
        const direction = point.clone().sub(camera.position);
        const ray = new Raycaster(camera.position, direction.normalize(), 0, camera.position.distanceTo(point));
        if (ray.intersectObjects(meshes, false).length) throw new Error(`${id} · rock obscures ${part}`);
      }
    }, id);
    assert.deepEqual(errors, []);
    console.log(`PASS ${id} ${viaPortrait ? "via portrait" : "at the reef"} in frame and clear of boulders`);
  } finally {
    await app.close();
  }
}

try {
  await check("plesiosaurus");
  await check("mosasaurus");
  await check("plesiosaurus", true);
} finally {
  await rm(dataDir, { recursive: true, force: true });
}
