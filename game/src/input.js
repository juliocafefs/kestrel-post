// Keyboard and mouse, folded into one small control state each frame.
// W/S throttle · arrows or A/D bank and climb · Space drop · B brake
// C camera · P pause · R restart · H help · M mute · 1-3 pick a sortie.
// Holding the mouse steers toward the pointer, for gentle corrections.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { down: false, x: 0.5, y: 0.5 };
  const pressed = new Set(); // edge-triggered keys, drained by the game

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());

  canvas.addEventListener("pointerdown", (e) => {
    mouse.down = true;
    updateMouse(e);
    pressed.add("MouseClick");
  });
  window.addEventListener("pointerup", () => { mouse.down = false; });
  canvas.addEventListener("pointermove", updateMouse);
  function updateMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;
    mouse.px = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.py = (e.clientY - rect.top) * (canvas.height / rect.height);
  }

  return {
    mouse,
    take(code) {
      const had = pressed.has(code);
      pressed.delete(code);
      return had;
    },
    read() {
      let bank = 0;
      let climb = 0;
      if (keys.has("ArrowLeft") || keys.has("KeyA")) bank -= 1;
      if (keys.has("ArrowRight") || keys.has("KeyD")) bank += 1;
      if (keys.has("ArrowUp")) climb += 1;
      if (keys.has("ArrowDown")) climb -= 1;
      if (mouse.down) {
        bank += Math.max(-1, Math.min(1, (mouse.x - 0.5) * 2.4));
        climb += Math.max(-1, Math.min(1, (0.5 - mouse.y) * 2.2));
      }
      return {
        bank: Math.max(-1, Math.min(1, bank)),
        climb: Math.max(-1, Math.min(1, climb)),
        throttleUp: keys.has("KeyW") || keys.has("ShiftLeft"),
        throttleDown: keys.has("KeyS") || keys.has("ControlLeft"),
        brake: keys.has("KeyB"),
        drop: pressed.has("Space"),
      };
    },
    drainDrop() { pressed.delete("Space"); },
  };
}
