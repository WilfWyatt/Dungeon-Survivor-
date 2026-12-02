// One input surface for both keyboard and touch.
// Consumers read `input.move` (normalised -1..1) and `input.attack`.

export const input = {
  move: { x: 0, y: 0 },
  attack: false,
};

const CODE_TO_DIRECTION = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

const RADIUS = 42;

const held = { up: false, down: false, left: false, right: false };
const touch = { active: false, x: 0, y: 0 };

function refresh() {
  if (touch.active) {
    input.move.x = touch.x;
    input.move.y = touch.y;
    return;
  }
  input.move.x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  input.move.y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
}

function releaseAll() {
  held.up = held.down = held.left = held.right = false;
  touch.active = false;
  touch.x = 0;
  touch.y = 0;
  input.attack = false;
  refresh();
}

function bindKeyboard() {
  window.addEventListener('keydown', (event) => {
    const direction = CODE_TO_DIRECTION[event.code];
    if (direction) {
      held[direction] = true;
      refresh();
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      input.attack = true;
      event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    const direction = CODE_TO_DIRECTION[event.code];
    if (direction) {
      held[direction] = false;
      refresh();
      return;
    }
    if (event.code === 'Space') input.attack = false;
  });

  window.addEventListener('blur', releaseAll);
}

function capture(element, pointerId) {
  try {
    element.setPointerCapture(pointerId);
  } catch (error) {
    // Older engines throw here; the window-level release below still covers us.
  }
}

function bindStick(stick, nub) {
  let pointerId = null;

  const reset = () => {
    pointerId = null;
    touch.active = false;
    touch.x = 0;
    touch.y = 0;
    nub.style.transform = 'translate(0, 0)';
    refresh();
  };

  const track = (event) => {
    const rect = stick.getBoundingClientRect();
    const centreX = rect.left + rect.width / 2;
    const centreY = rect.top + rect.height / 2;
    let dx = event.clientX - centreX;
    let dy = event.clientY - centreY;
    const length = Math.hypot(dx, dy);
    if (length > RADIUS) {
      dx = (dx / length) * RADIUS;
      dy = (dy / length) * RADIUS;
    }
    nub.style.transform = `translate(${dx}px, ${dy}px)`;
    touch.active = true;
    touch.x = dx / RADIUS;
    touch.y = dy / RADIUS;
    refresh();
  };

  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    pointerId = event.pointerId;
    // Track first: capture can throw, and movement should still work if it does.
    track(event);
    capture(stick, pointerId);
  });

  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    track(event);
  });

  // The finger often leaves the 104px circle, so release on the window.
  window.addEventListener('pointerup', (event) => {
    if (event.pointerId === pointerId) reset();
  });
  window.addEventListener('pointercancel', (event) => {
    if (event.pointerId === pointerId) reset();
  });
  stick.addEventListener('lostpointercapture', () => {
    if (pointerId !== null) reset();
  });
}

function bindAttack(button) {
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    input.attack = true;
    capture(button, event.pointerId);
  });

  const release = () => {
    input.attack = false;
  };

  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  button.addEventListener('pointerleave', release);
}

export function initInput({ stick, nub, attack }) {
  bindKeyboard();
  bindStick(stick, nub);
  bindAttack(attack);
}
