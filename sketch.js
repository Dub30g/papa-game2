// =====================================================================
//  GEFELICITEERD PAPA!!  -  cleaned-up version of the game (one file)
//
//  1. Settings & enemy table      4. Upgrades
//  2. Game state                  5. Menu screens
//  3. Enemies                     6. Playing, HUD & game over
//                                 7. Input (taps / clicks)
// =====================================================================

// ---------------------------------------------------------------------
// 1. SETTINGS & ENEMY TABLE
// ---------------------------------------------------------------------
const START_CRYSTALS = 0;
const BULLET_SPEED = 10;
const BULLET_R = 15;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const RED = [255, 0, 0], YELLOW = [255, 255, 0], GREEN = [0, 255, 0];

// One row per enemy type. The columns are:
// name, colour, size, health, damage to player, speed (screen width / this),
// spawn rate (lower = more enemies), points, [crystal drop: 1-in-N chance, max], 
// [health bar: width, height, height above enemy], bullet-hit tweak, player-hit tweak
const TYPES = [
  ["Enemy 1 (orange)",    [255, 165, 0],   50,  100,  60,  800, 1000,   300, [3, 3],  [60, 15, 55],  32, 75],
  ["Enemy 2 (pink)",      [255, 0, 165],   30,   20,  30,  320,  500,   100, [3, 2],  [40, 10, 40],  25, 62],
  ["Enemy 3 (red)",       [255, 0, 0],     80,  200,  90, 1000, 1200,   600, [2, 4],  [80, 15, 75],  40, 88],
  ["Enemy 4 (purple)",    [153, 50, 204],  40,   60,  45,  533,  900,   200, [2, 2],  [50, 12, 45],  25, 69],
  ["Enemy 5 (blue)",      [0, 255, 255],   60,  140,  70,  941, 1080,   400, [2, 3],  [60, 15, 65],  45, 65],
  ["Enemy 6 (dark blue)", [51, 51, 255],   70,  180,  80,  842, 1120,   500, [2, 4],  [80, 15, 70],  40, 83],
  ["Enemy 7 (dark red)",  [102, 0, 0],    160, 1000, 500, 1600,    0, 10000, [2, 10], [140, 25, 120], 10, 0], // the boss
].map(([name, color, r, health, damage, speedDiv, spawn, points, drop, bar, bk, pk]) => ({
  name, color, r, health, maxHealth: health, damage, speedDiv, spawn, points, drop, bar, bk, pk,
  m: 1,          // distance multiplier used in hit tests
  list: [],      // the enemies of this type that are alive right now
  killed: false, // did this type deliver the killing blow?
}));
const BOSS = TYPES[6];
BOSS.m = 2; // the boss uses a slightly different hit test
const REGULAR = TYPES.slice(0, 6); // upgrades only touch the six normal enemies

window.addEventListener("contextmenu", (e) => e.preventDefault(), true);

// The fake "Coolboard": size, name, x position (width / this), score text, y position
const COOLBOARD = [
  [30, "hobbol:",              1.55, "100000 points", 150],
  [30, "remi:",                1.55, "950000 points", 195],
  [22, "epic reggea dj:",      1.5,  "880000 points", 240],
  [30, "Rambo",                1.55, "850000 points", 285],
  [18, "humble daddy hobbol",  1.5,  "820000 points", 330],
  [18, "klusjesman skank",     1.55, "780000 points", 375],
  [22, "back-a-wall",          1.55, "760000 points", 425],
  [30, "marijn:",              1.55, "600000 points", 470],
  [22, "papa hobbol:",         1.55, "570000 points", 515],
  [22, "pro opschepper:",      1.55, "500000 points", 560],
];

// ---------------------------------------------------------------------
// 2. GAME STATE
// ---------------------------------------------------------------------
let scene = "home"; // "home" | "controls" | "score" | "game"
let player, center;
let bullets = [];
let bulletAmount = 1, bulletDamage = 40, reload = 300, lastShot = 0;
let critChance = 0, rarity = 0, shield = 0, speedMult = 1;
let crystal = START_CRYSTALS, points = 0;
let killedTotal = 0, bulletsFired = 0, playMs = 0;
let bossQueued = false;
let offers = null; // the 3 upgrade cards while the upgrade screen is open
let playerName = "", submitted = false;
let scores = [];
let shieldImg, playerImg, clickSound, gameStartSound, playerDamagedSound, playerShootSound, playerUpgradeSound;

function preload() {
  shieldImg = loadImage("shield.png");
  playerImg = loadImage("Basepicture.png");
  clickSound = loadSound("mouse-click.mp3");
  gameStartSound = loadSound("game-start.mp3");
  playerDamagedSound = loadSound("player-damaged.mp3");
  playerShootSound = loadSound("player-shoot.mp3");
  playerUpgradeSound = loadSound("player-upgrade.mp3");
}

function setup() {
  createCanvas(min(window.innerWidth, window.innerHeight), window.innerHeight);
  textFont("Calibri");
  player = { x: width / 2, y: height / 2, r: 100, hp: 300 };
  center = createVector(width / 2, height / 2);

  // every second the normal enemies spawn a little more often (down to a limit)
  setInterval(() => REGULAR.forEach((t) => { if (t.spawn > 20) t.spawn--; }), 1000);
}

function draw() {
  if (scene === "home") homeScreen();
  if (scene === "controls") controlsScreen();
  if (scene === "score") scoreScreen();
  if (scene === "game") gameScreen();
}

// ---------------------------------------------------------------------
// 3. ENEMIES
// ---------------------------------------------------------------------
class Enemy {
  constructor(type) {
    this.t = type;
    this.hp = type.health;
    // appear just outside a random side of the screen
    const side = int(random(4)), r = type.r;
    this.pos = createVector(
      side === 0 ? -r : side === 2 ? width + r : random(width),
      side === 1 ? -r : side === 3 ? height + r : random(height)
    );
  }

  update() { // walk straight towards the player
    const speed = (width / this.t.speedDiv) * speedMult;
    this.pos.add(p5.Vector.sub(center, this.pos).limit(speed));
  }

  show() {
    const { color, r, bar: [w, h, up], maxHealth } = this.t;
    noStroke();
    fill(color);
    ellipse(this.pos.x, this.pos.y, r);

    stroke(255);
    strokeWeight(2);
    noFill();
    rect(this.pos.x - w / 2, this.pos.y - up, w, h);
    noStroke();
    fill(255, 0, 0);
    rect(this.pos.x - w / 2, this.pos.y - up, map(this.hp, 0, maxHealth, 0, w), h);
  }

  damage() { // a critical hit does double damage
    this.hp -= bulletDamage * (random(100) < critChance ? 2 : 1);
  }
}

// Everything that happens for ONE enemy type in one frame:
// move & draw them, maybe spawn one, bullet hits, then hits on the player.
function runType(t) {
  t.list.forEach((e) => { e.update(); e.show(); });

  if (t === BOSS) {
    if (bossQueued) t.list.push(new Enemy(t));
    bossQueued = false;
  } else if (int(random(1, t.spawn)) === 1) {
    t.list.push(new Enemy(t));
  }

  // bullets hitting enemies (a bullet is used up by the first enemy it hits)
  bullets = bullets.filter((b) => {
    const e = t.list.find((e) => dist(b.x, b.y, e.pos.x, e.pos.y) * t.m + t.bk < BULLET_R + t.r);
    if (!e) return true;
    e.damage();
    if (e.hp <= 0) {
      t.list.splice(t.list.indexOf(e), 1);
      killedTotal++;
      points += t.points;
      if (int(random(0, t.drop[0])) === 0) crystal += int(random(1, t.drop[1]));
    }
    return false;
  });

  // enemies touching the player (the shield halves the damage and is used up)
  t.list = t.list.filter((e) => {
    if (dist(player.x, player.y, e.pos.x, e.pos.y) * t.m + t.pk >= player.r + t.r) return true;
    playerDamagedSound.play();
    player.hp -= shield > 0 ? t.damage / 2 : t.damage;
    if (shield > 0) shield--;
    if (player.hp <= 0) t.killed = true;
    return false;
  });
}

// ---------------------------------------------------------------------
// 4. UPGRADES
// ---------------------------------------------------------------------
// Rarity levels: card colour and the strength of each effect.
const TIERS = [
  { color: [192, 192, 192], pct: 10, hp: 60,  dmg: 15, rarity: 50,  shields: 1 }, // common
  { color: [127, 255, 0],   pct: 15, hp: 100, dmg: 20, rarity: 100, shields: 2 }, // uncommon
  { color: [0, 112, 221],   pct: 20, hp: 150, dmg: 30, rarity: 150, shields: 3 }, // rare
  { color: [163, 53, 238],  pct: 25, hp: 200, dmg: 40, rarity: 200, shields: 4 }, // epic
  { color: [255, 128, 0],   pct: 30, hp: 300, dmg: 50, rarity: 250, shields: 5 }, // legendary
];

// The 9 kinds of upgrade: each one gives its card text and what it does.
const UPGRADES = [
  (t) => ({ text: `Your cannon reloads ${t.pct}% faster`,
            apply: () => (reload *= 1 - t.pct / 100) }),
  (t) => ({ text: `You have ${t.hp} more health`,
            apply: () => (player.hp += t.hp) }),
  (t) => ({ text: `You do ${t.dmg}% more damage`,
            apply: () => (bulletDamage *= 1 + t.dmg / 100) }),
  (t) => ({ text: `You have a +${t.pct}% more chance to critical hit (critical hit does +100% damage)`,
            apply: () => (critChance = min(100, critChance + t.pct)) }),
  (t) => ({ text: `Enemies do ${t.pct}% less damage`,
            apply: () => REGULAR.forEach((e) => (e.damage *= 1 - t.pct / 100)) }),
  (t) => ({ text: "You are more likely to find rarer upgrades",
            apply: () => (rarity = min(975, rarity + t.rarity)) }),
  (t) => ({ text: `Enemies move ${t.pct}% slower`,
            apply: () => (speedMult *= 1 - t.pct / 100) }),
  (t) => ({ text: `Enemies spawn in with ${t.pct}% less health`,
            apply: () => REGULAR.forEach((e) => (e.health *= 1 - t.pct / 100)) }),
  (t) => ({ text: t.shields === 1
              ? "You get a shield that blocks 50% damage the next time you get hit"
              : `You get ${t.shields} shields that block 50% damage the next time you get hit`,
            apply: () => (shield += t.shields) }),
];

function rollUpgrades() {
  return [0, 1, 2].map(() => {
    const roll = int(random(rarity, 1000));
    const tier = TIERS[[600, 800, 900, 975].filter((limit) => roll > limit).length];
    return { tier, ...random(UPGRADES)(tier) };
  });
}

function upgradeScreen() {
  push();
  rectMode(CENTER);
  textAlign(CENTER, CENTER);
  offers.forEach((o, i) => {
    stroke(255);
    strokeWeight(2);
    fill(o.tier.color);
    rect(width / 2, [height / 4.4, height / 2, height / 1.297][i], width * 0.8, height / 3.9);
    noStroke();
    fill(0);
    textSize(width / 30);
    text(o.text, width / 2, (height / 4) * (i + 1), width * 0.7);
  });
  pop();
}

function pickUpgrade() { // which of the 3 cards was tapped?
  const card = [
    [height / 10, height / 2.86],
    [height / 2.8, height / 1.559],
    [height / 1.55, height * 0.9],
  ].findIndex(([top, bottom]) => mouseY >= top && mouseY <= bottom);
  if (card < 0 || mouseX < width / 10 || mouseX > width * 0.9) return;
  offers[card].apply();
  playerUpgradeSound.play();
  offers = null; // close the upgrade screen, the game carries on
}

// ---------------------------------------------------------------------
// 5. MENU SCREENS
// ---------------------------------------------------------------------
// Draws an oval button (position and size as fractions of the screen) and
// says whether it is being pressed right now.
function button(label, cx, cy, w, h, col) {
  cx *= width; cy *= height; w *= width; h *= height;
  fill(col);
  noStroke();
  textSize(width / 30);
  textAlign(CENTER);
  text(label, cx, cy);
  noFill();
  stroke(col);
  strokeWeight(2);
  ellipse(cx, cy, w, h);
  return mouseIsPressed && abs(mouseX - cx) < w / 2 && abs(mouseY - cy) < h / 2;
}

function go(next) {
  clickSound.play();
  scene = next;
}

function startGame() {
  gameStartSound.play();
  scene = "game";
}

function homeScreen() {
  background(0);
  strokeWeight(1);
  stroke(255, 255, 0);
  line(0, height * 0.1, width, height * 0.1);
  stroke(0, 255, 0);
  line(0, height * 0.7375, width, height * 0.7375);

  fill(RED);
  noStroke();
  textSize(width / 20);
  textAlign(CENTER);
  text("GEFELICITEERD PAPA!!", width * 0.5, height * 0.06);

  if (button("START GAME", 0.5, 0.2083375, 0.5, 0.15, RED)) startGame();
  if (button("TUTORIAL", 0.5, 0.416675, 0.5, 0.15, YELLOW)) go("controls");
  if (button("SCOREBOARD", 0.5, 0.625, 0.5, 0.15, GREEN)) go("score");
}

function controlsScreen() {
  background(0);
  rectMode(CORNER);
  fill(GREEN);
  stroke(255, 255, 0);
  strokeWeight(1);
  textAlign(LEFT);
  textSize(width / 30);
  [
    ["HEY PAP GEFELICITEERD MET JE VERJAARDAG", 0.1],
    ["IK BEN HEEL BLIJ DAT JE MIJN GAME ZO LEUK VIND", 0.175],
    ["DUS HEB IK EEN SPECIALE VERSIE VOOR JOUW GEMAAKT", 0.225],
    ["IK HOOP DAT JE EEN GOEDE VERJAARDAG HEBT", 0.35],
    ["EN SUCCES OM HOGE SCORES TE HALEN", 0.425],
  ].forEach(([msg, y]) => text(msg, 0.075 * width, y * height));

  noFill();
  stroke(RED);
  strokeWeight(4);
  rect(0.05 * width, 0.05 * height, 0.9 * width, 0.671 * height);

  if (button("START", 0.3, 0.81, 0.3, 0.1, RED)) startGame();
  if (button("SCOREBOARD", 0.7, 0.81, 0.3, 0.1, YELLOW)) go("score");
  if (button("HOME", 0.3, 0.94, 0.3, 0.1, GREEN)) go("home");
}

function scoreScreen() {
  background(0);
  if (button("START", 0.3, 0.81, 0.3, 0.1, RED)) startGame();
  if (button("HOME", 0.3, 0.94, 0.3, 0.1, YELLOW)) go("home");
  if (button("CONTROLS", 0.7, 0.94, 0.285, 0.1, GREEN)) go("controls");

  // (the online scoreboard is switched off, so this list stays empty)
  // top 10 list
  noStroke();
  textAlign(CENTER);
  fill(255);
  textSize(50);
  text("Scoreboard", width / 4.4, 80);
  scores.slice(0, 10).forEach((s, i) => {
    const y = 150 + 45 * i;
    fill(255);
    textSize(30);
    text(i + 1 + ".   ", width / 14, y);
    textSize(30 - s.name.length); // long names get smaller letters
    text(s.name + ":", width / 7, y);
    text(s.score + " points", width / 3, y);
  });

  // the made-up "Coolboard"
  fill(GREEN);
  textSize(50);
  text("Coolboard", width / 1.35, 80);
  COOLBOARD.forEach(([size, name, x, pts, y], i) => {
    fill([RED, YELLOW, GREEN][i % 3]);
    textSize(30);
    text(i + 1 + ".   ", width / 1.85, 150 + 45 * i);
    textSize(size);
    text(name, width / x, y);
    text(pts, width / 1.18, y);
  });
}

// ---------------------------------------------------------------------
// 6. PLAYING, HUD & GAME OVER
// ---------------------------------------------------------------------
function gameScreen() {
  background(0);
  if (offers) return upgradeScreen();
  if (player.hp > 0) play();
  if (player.hp <= 0) gameOver();
}

function play() {
  playMs += deltaTime;
  rectMode(CORNER);
  TYPES.forEach(runType);
  drawHUD();

  // the player (a brown ring with the picture inside)
  noFill();
  strokeWeight(2);
  stroke(138, 102, 66);
  ellipse(player.x, player.y, player.r);
  noStroke();
  imageMode(CENTER);
  image(playerImg, player.x, player.y, player.r - 35, player.r - 35);

  // bullets: draw, move, and throw away the ones that left the screen
  bullets = bullets.filter((b) => {
    fill(255, 0, 0);
    stroke(128, 128, 0);
    strokeWeight(2);
    ellipse(b.x, b.y, BULLET_R);
    b.x += BULLET_SPEED * cos(b.angle);
    b.y += BULLET_SPEED * sin(b.angle);
    return b.x > -BULLET_R && b.x < width + BULLET_R && b.y > -BULLET_R && b.y < height + BULLET_R;
  });
}

// One of the three shop boxes at the bottom of the screen
// (lights up red once you can afford it)
function shopBox(cost, boxX, size, lines) {
  const c = crystal >= cost ? [255, 20, 0] : [0, 20, 0];
  noFill();
  stroke(c);
  strokeWeight(3);
  rect(boxX, height / 1.2, width / 3, height / 3);
  noStroke();
  fill(c);
  textSize(size);
  lines.forEach(([s, x, y]) => text(s, x, y));
}

function drawHUD() {
  noStroke();
  textSize(width / 25);
  textAlign(CENTER, BASELINE);
  fill(255, 255, 0);
  text("points: " + int(points), width / 2, 40);

  textAlign(LEFT);
  fill(255, 0, 0);
  text("crystals: " + int(crystal), 10, 40);
  fill(0, 255, 0);
  text("health: " + int(player.hp), width / 1.2698, 40);

  if (shield >= 1) {
    imageMode(CENTER);
    image(shieldImg, width - 150, 80, 50, 50);
    text("x " + shield, width - 90, 115);
  }

  shopBox(10, -3, width / 25, [
    ["Upgrade", width / 12, height / 1.1],
    ["(10 crystals)", width / 24, height / 1.03],
  ]);
  shopBox(20, width - width / 3 + 3, width / 25, [
    ["extra bullet", width / 1.35, height / 1.1],
    ["(20 crystals)", width / 1.37, height / 1.03],
  ]);
  shopBox(30, width / 3, width / 30, [
    ["boss enemie", width / 2.4, height / 1.13],
    ["Contains 10000 points\n         (30 crystals)", width / 2.9, height / 1.08],
  ]);
}

function gameOver() {
  rectMode(CORNER);
  background(0);
  stroke(0, 255, 255);
  strokeWeight(2);
  fill(255);
  textAlign(CENTER, BASELINE);
  textSize(45);
  text("GAME OVER ", width / 2, height / 2);
  text("THANKS FOR PLAYING ", width / 2, height / 2 + 45);
  text("Your Score: " + points, width / 2, height / 2 + 120);
  text("Your Crystals: " + crystal, width / 2 + 22, height / 2 + 165);
  textSize(32);
  text(`Name: ${playerName}`, width / 2, 50);
  text("ENTER", width / 2, height / 1.2);

  strokeWeight(1);
  for (let i = 0; i < ALPHABET.length; i++) { // the letter keys
    text(ALPHABET[i], 25 + i * 30, 100);
    rect(10 + i * 30, 100, 32);
  }
}

function submitScore() {
  // no online scoreboard any more: just start over
  if (submitted) return;
  submitted = true;
  location.reload();
}

// ---------------------------------------------------------------------
// 7. INPUT  (p5 calls touchStarted for every tap / mouse click)
// ---------------------------------------------------------------------
function touchStarted() {
  userStartAudio(); // lets the browser play sound after the first click
  if (scene !== "game") return;
  if (offers) return pickUpgrade();

  if (player.hp <= 0) { // game over: type your name
    if (mouseX > width / 2 - 50 && mouseX < width / 2 + 60 &&
        mouseY > height / 1.5 + 80 && mouseY < height / 1.2 + 10) return submitScore();
    const letter = floor((mouseX - 10) / 30);
    if (playerName.length <= 10 && mouseY > 100 && mouseY < 132 && letter >= 0 && letter < ALPHABET.length) {
      playerName += ALPHABET[letter];
    }
    return;
  }

  // shoot towards the tap (extra bullets fan out in a circle)
  if (millis() - lastShot >= reload) {
    playerShootSound.play();
    for (let a = 0; a < bulletAmount; a++) {
      bullets.push({
        x: player.x,
        y: player.y,
        angle: map(a, 0, bulletAmount, 0, TWO_PI) + atan2(mouseY - player.y, mouseX - player.x),
      });
      bulletsFired++;
    }
    lastShot = millis();
  }

  // the shop boxes at the bottom of the screen
  if (mouseY >= height / 1.2 && mouseY <= height) {
    if (crystal >= 20 && mouseX >= width - width / 3) { // extra bullet
      bulletAmount++;
      crystal -= 20;
    }
    if (crystal >= 30 && abs(mouseX - width / 2) <= 50) { // boss
      bossQueued = true;
      crystal -= 30;
    }
    if (crystal >= 10 && mouseX <= width / 3) { // upgrade
      crystal -= 10;
      offers = rollUpgrades();
    }
  }
}
