function approach(monster, nx, ny, dist, stop, speed, dt) {
  if (dist > stop) {
    monster.x += nx * speed * dt;
    monster.y += ny * speed * dt;
    monster.moving = true;
    return;
  }
  monster.moving = false;
}

export function stepMonster(monster, player, dt) {
  const dx = player.x - monster.x;
  const dy = player.y - monster.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  monster.guarding = false;
  monster.stealth = Math.max(0, (monster.stealth || 0) - dt);
  monster.tired = Math.max(0, (monster.tired || 0) - dt);
  monster.parry = Math.max(0, (monster.parry || 0) - dt);
  monster.attackCd -= dt;
  const behavior = monster.behavior || "chase";
  const speed = monster.speed * (monster.tired > 0 ? 0.45 : 1);
  const stop = (monster.reach || 30) + player.radius;
  let attack = false;
  let projectile = null;

  if (behavior === "dummy") {
    approach(monster, nx, ny, dist, stop, speed * 0.75, dt);
    attack = dist < stop + 8;
  } else if (behavior === "bandit") {
    approach(monster, nx, ny, dist, stop, speed, dt);
    attack = dist < stop + 8 && monster.tired <= 0;
  } else if (behavior === "spear") {
    if (dist < 130) {
      monster.x -= nx * speed * dt;
      monster.y -= ny * speed * dt;
      monster.moving = true;
    } else {
      approach(monster, nx, ny, dist, 180, speed, dt);
    }
    attack = dist < (monster.reach || 78) + player.radius && dist > 70;
  } else if (behavior === "assassin") {
    if (monster.stealth <= 0 && dist < 240 && Math.random() < dt * 0.35) {
      monster.stealth = 1.1;
    }
    const backX = monster.stealth > 0 ? -player.facingX : nx;
    const backY = monster.stealth > 0 ? -player.facingY : ny;
    approach(monster, backX, backY, dist, monster.stealth > 0 ? 24 : stop, speed, dt);
    if (monster.stealth > 0) {
      monster.facingX = nx;
      monster.facingY = ny;
    }
    attack = dist < stop + 6;
  } else if (behavior === "shield") {
    const turn = 1 - Math.exp(-dt * 2.2);
    monster.facingX = monster.facingX * (1 - turn) + nx * turn;
    monster.facingY = monster.facingY * (1 - turn) + ny * turn;
    const facing = Math.hypot(monster.facingX, monster.facingY) || 1;
    monster.facingX /= facing;
    monster.facingY /= facing;
    approach(monster, nx, ny, dist, stop, speed * 0.85, dt);
    monster.guarding = dist < 120;
    attack = dist < stop + 8;
  } else if (behavior === "archer") {
    if (dist < 150) {
      monster.x -= nx * speed * dt;
      monster.y -= ny * speed * dt;
      monster.moving = true;
    } else if (dist > 280) {
      approach(monster, nx, ny, dist, 240, speed, dt);
    } else {
      monster.moving = false;
    }
    if (dist < 320 && monster.attackCd <= 0) {
      projectile = { speed: 220, damage: monster.attackDamage };
      attack = false;
    }
  } else if (behavior === "vermin") {
    approach(monster, nx, ny, dist, stop, speed, dt);
    attack = dist < stop + 6;
  } else if (behavior === "elite") {
    const phase = monster.hp < monster.maxHp * 0.5;
    if (phase && dist < 90) {
      monster.x -= nx * speed * 0.6 * dt;
      monster.y -= ny * speed * 0.6 * dt;
      monster.moving = true;
    } else {
      approach(monster, nx, ny, dist, phase ? 70 : stop, speed, dt);
    }
    attack = dist < (phase ? 90 : stop + 8);
  } else if (behavior === "master") {
    approach(monster, nx, ny, dist, stop, speed, dt);
    attack = dist < stop + 10;
    if (player.swing > 0 && dist < 80 && monster.parry <= 0 && monster.attackCd < 0.2) {
      monster.parry = 0.35;
    }
  } else if (behavior === "spirit") {
    const prefer = 180;
    let moveX = -ny;
    let moveY = nx;
    if (dist > prefer + 36) {
      moveX = nx;
      moveY = ny;
    } else if (dist < prefer - 48) {
      moveX = -nx;
      moveY = -ny;
    }
    monster.x += moveX * speed * dt;
    monster.y += moveY * speed * dt;
    monster.moving = true;
    if (monster.blinkIn == null) {
      monster.blinkIn = 3.2;
    }
    monster.blinkIn -= dt;
    if (monster.blinkIn <= 0) {
      monster.blinkIn = 4.2;
      monster.x += moveX * 64;
      monster.y += moveY * 64;
    }
    if (dist < 280 && monster.attackCd <= 0) {
      projectile = { speed: 180, damage: monster.attackDamage * 0.85 };
    }
  } else {
    approach(monster, nx, ny, dist, stop, speed, dt);
    attack = dist < stop + 10;
  }

  if (behavior !== "shield") {
    monster.facingX = nx;
    monster.facingY = ny;
  }
  return { dist, attack, projectile };
}
