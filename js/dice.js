/* dice.js — a reusable pair of procedural dice and their board-level roll. */
(function () {
  'use strict';

  const SIZE = 0.48;
  const HALF = SIZE / 2;
  const BEVEL = 0.043;
  const CORE = HALF - BEVEL;
  const TAU = Math.PI * 2;
  const UP = new THREE.Vector3(0, 1, 0);
  const AXES = [
    new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
    UP, new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)
  ];
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z. Opposites sum to seven.
  const FACES = [3, 4, 1, 6, 2, 5];
  const PIPS = [
    [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]
  ];
  const FLAT = AXES.map(function (axis) {
    return new THREE.Quaternion().setFromUnitVectors(axis, UP);
  });
  const localUp = new THREE.Vector3();
  const inverse = new THREE.Quaternion();
  const { clamp, lerp, smoothstep } = THREE.MathUtils;

  let group, dice, boardY;
  let hiding = false;

  function pipAtlas(body, pip, rim) {
    return ENGINE.canvasTexture(512, 256, function (ctx, w, h) {
      const cell = w / 4;
      ctx.fillStyle = body;
      ctx.fillRect(0, 0, w, h);
      FACES.forEach(function (number, face) {
        const x = (face % 4) * cell;
        const y = Math.floor(face / 4) * cell;
        PIPS[number - 1].forEach(function (point) {
          const cx = x + (0.25 + 0.25 * (point % 3)) * cell;
          const cy = y + (0.25 + 0.25 * Math.floor(point / 3)) * cell;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.072, 0, TAU);
          ctx.fillStyle = rim;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(cx, cy + cell * 0.006, cell * 0.061, 0, TAU);
          ctx.fillStyle = pip;
          ctx.fill();
          // A fine light-catching edge makes the printed dots read as inset
          // without adding geometry or another material to the die.
          ctx.beginPath();
          ctx.arc(cx, cy + cell * 0.006, cell * 0.050, 0.20 * Math.PI, 0.80 * Math.PI);
          ctx.strokeStyle = 'rgba(255,255,255,0.32)';
          ctx.lineWidth = cell * 0.009;
          ctx.stroke();
        });
      });
    });
  }

  function dieGeometry() {
    const geometry = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
    const { position, normal, uv } = geometry.attributes;
    const n = new THREE.Vector3();
    const uvStops = [0.035, 0.065, 0.935, 0.965];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      // The outer grid rows wrap the bevel, sharing normals across face seams.
      n.set(Math.trunc(2 * x), Math.trunc(2 * y), Math.trunc(2 * z)).normalize();
      position.setXYZ(i, Math.sign(x) * CORE + n.x * BEVEL,
        Math.sign(y) * CORE + n.y * BEVEL, Math.sign(z) * CORE + n.z * BEVEL);
      normal.setXYZ(i, n.x, n.y, n.z);

      const face = Math.floor(i / 16); // 4 × 4 vertices per face
      const u = uvStops[Math.round(uv.getX(i) * 3)];
      const v = uvStops[Math.round(uv.getY(i) * 3)];
      uv.setXY(i, ((face % 4) + u) / 4, (1 - Math.floor(face / 4) + v) / 2);
    }
    geometry.clearGroups(); // One atlas and one draw call per die.
    return geometry;
  }

  function shadowTexture() {
    return ENGINE.canvasTexture(64, 64, function (ctx, w, h) {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(33,20,13,0.66)');
      g.addColorStop(0.48, 'rgba(33,20,13,0.50)');
      g.addColorStop(1, 'rgba(33,20,13,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function build(scene, world) {
    if (group) return DICE;
    boardY = world.const.TOP_Y;
    group = new THREE.Group();
    group.name = 'dice-roll';
    group.visible = false;
    scene.add(group);

    const geometry = dieGeometry();
    const shadowGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const shadowMap = shadowTexture();
    dice = [
      ['ivory', '#fbf4e2', '#151310', '#b9aa8e'],
      ['red', '#d8262c', '#ffffff', '#8a1019']
    ].map(function ([name, body, pip, rim], i) {
      const material = ENGINE.toon(0xffffff);
      material.map = pipAtlas(body, pip, rim);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'die-' + name;
      mesh.renderOrder = 2;
      const base = new THREE.Group();
      base.add(mesh);

      const shadow = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({
        map: shadowMap, transparent: true, depthWrite: false
      }));
      shadow.renderOrder = 1;
      group.add(shadow, base);
      return {
        base, mesh, shadow,
        side: i === 0 ? -1 : 1,
        axis: new THREE.Vector3(i === 0 ? 1 : -0.55, 0.33, 0.78).normalize(),
        rest: new THREE.Quaternion()
      };
    });
    return DICE;
  }

  function halfHeight(quaternion) {
    localUp.copy(UP).applyQuaternion(inverse.copy(quaternion).invert());
    const x = Math.abs(localUp.x), y = Math.abs(localUp.y), z = Math.abs(localUp.z);
    const sum = x + y + z;
    // Support of the rounded mesh: core cube plus the furthest bevel vertex.
    const edge = (sum - Math.min(x, y, z)) * Math.SQRT1_2;
    return CORE * sum + BEVEL * Math.max(x, y, z, edge, sum / Math.sqrt(3));
  }

  function pose(die, x, z, surface, angle, lift, squash, drift) {
    const { base, mesh, shadow, side } = die;
    const scaleY = 1 - squash;
    mesh.quaternion.setFromAxisAngle(die.axis, angle).multiply(die.rest);
    base.scale.set(1 + squash * 0.35, scaleY, 1 + squash * 0.35);
    base.position.set(
      x + side * (0.37 + drift * 0.14),
      surface + halfHeight(mesh.quaternion) * scaleY + lift,
      z + side * 0.09 + drift * 0.46
    );
    shadow.position.set(base.position.x, surface + 0.003, base.position.z);
    shadow.scale.setScalar(SIZE * (1.58 + 0.20 * lift));
    shadow.material.opacity = 0.78 / (1 + 1.5 * lift);
  }

  function roll({ x, z, y = boardY + HALF, onLand, power = 1 }) {
    ENGINE.clearTweens('dice');
    hiding = false;
    group.visible = true;
    power = clamp(power, 0.8, 1.2);
    const surface = y - HALF; // y is the die centre when it rests flat.
    dice.forEach(function (die) {
      const face = Math.floor(Math.random() * FLAT.length);
      const yaw = Math.floor(Math.random() * 4) * Math.PI / 2;
      die.rest.setFromAxisAngle(UP, yaw).multiply(FLAT[face]);
      const material = die.mesh.material;
      material.opacity = 1;
      if (material.transparent) {
        material.transparent = false;
        material.depthWrite = true;
        material.needsUpdate = true;
      }
    });

    function land() {
      dice.forEach(function (die) {
        pose(die, x, z, surface, 0, 0, 0, 0);
      });
      if (onLand) onLand();
    }

    if (ENGINE.reduce) {
      land();
      return 0;
    }

    const duration = 1.4 + 0.4 * (power - 1);
    function frame(k) {
      dice.forEach(function (die, i) {
        const impact = 0.48 + i * 0.04;
        const rebound = impact + 0.045;
        const settle = 0.82 + i * 0.04;
        let angle, lift = 0, squash = 0;
        if (k < impact) {
          const fall = k / impact;
          lift = 5 * power * (1 - fall * fall);
          angle = 0.48 + (1.1 + i * 0.15) * TAU * power * (1 - fall) * (1 - fall * 0.25);
        } else if (k < rebound) {
          const press = (k - impact) / (rebound - impact);
          squash = 0.09 * Math.sin(Math.PI * press);
          angle = lerp(0.48, 0.40, press);
        } else if (k < settle) {
          const bounce = (k - rebound) / (settle - rebound);
          lift = 0.35 * power * 4 * bounce * (1 - bounce);
          angle = lerp(0.40, -0.14, bounce);
        } else {
          const rest = (k - settle) / (1 - settle);
          angle = lerp(-0.14, 0, smoothstep(k, settle, 1)) +
            0.035 * Math.sin(rest * Math.PI * 2) * (1 - rest);
          squash = 0.035 * Math.sin(Math.PI * rest);
          // One tiny final hop makes the second contact feel less mechanical;
          // both lift and rotation end exactly at the selected flat face.
          lift = 0.035 * power * Math.sin(Math.PI * rest);
        }
        pose(die, x, z, surface, angle, lift, squash, (1 - k) ** 2 * power);
      });
    }
    frame(0);
    ENGINE.animate({ dur: duration, ease: 'linear', tag: 'dice', update: frame, done: land });
    return duration;
  }

  function hide() {
    if (!group || !group.visible || hiding) return;
    ENGINE.clearTweens('dice');
    if (ENGINE.reduce) {
      group.visible = false;
      return;
    }
    hiding = true;
    const start = dice.map(function (die) {
      die.mesh.material.transparent = true;
      die.mesh.material.depthWrite = false;
      die.mesh.material.needsUpdate = true;
      return { y: die.base.position.y, shadowOpacity: die.shadow.material.opacity };
    });
    ENGINE.animate({
      dur: 0.4,
      ease: 'smooth',
      tag: 'dice',
      update: function (k) {
        dice.forEach(function (die, i) {
          die.base.position.y = start[i].y - 0.24 * k;
          die.mesh.material.opacity = 1 - k;
          die.shadow.material.opacity = start[i].shadowOpacity * (1 - k);
        });
      },
      done: function () {
        group.visible = false;
        hiding = false;
      }
    });
  }

  const DICE = (window.DICE = { build, roll, hide, update: function (dt, t) {} });
})();
