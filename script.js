const NIGHT_START_HOUR = 0;
const NIGHT_END_HOUR = 6;
const MINUTE_LENGTH_MS = 2000;
const INITIAL_POWER = 100;

const BASE_POWER_DRAIN_PER_TICK = 0.03;
const DOOR_POWER_DRAIN = 0.10;
const CAMERA_POWER_DRAIN = 0.06;

let currentHour = NIGHT_START_HOUR;
let currentMinute = 0;
let power = INITIAL_POWER;
let gameRunning = false;

let leftDoorClosed = false;
let rightDoorClosed = false;
let cameraActive = true;
let currentCamera = "ShowStage";

let nightDisplayEl;
let timeDisplayEl;
let powerDisplayEl;
let leftDoorButtonEl;
let rightDoorButtonEl;
let leftDoorStatusEl;
let rightDoorStatusEl;
let officeLogEl;
let camButtonsEls;
let camLabelEl;
let camDescriptionEl;
let camAnimatronicsEl;
let stateOverlayEl;
let stateTextEl;
let restartButtonEl;

let mainTickIntervalId = null;

const ROOM_DESCRIPTIONS = {
  "ShowStage": "Main stage with three animatronics.",
  "DiningArea": "A large dining area with tables.",
  "Backstage": "A backstage area with spare parts.",
  "WestHall": "A hallway leading to your left door.",
  "WestCorner": "A corner near the left door.",
  "EastHall": "A hallway leading to your right door.",
  "EastCorner": "A corner near the right door.",
  "SupplyCloset": "A narrow supply closet.",
  "Kitchen": "Dark and quiet."
};

const animatronics = [
  {
    id: "Bunny",
    name: "Bunny",
    currentRoom: "ShowStage",
    path: ["ShowStage", "DiningArea", "WestHall", "WestCorner"],
    movementIntervalMinutes: 3,
    lastMoveMinute: 0
  },
  {
    id: "Bear",
    name: "Bear",
    currentRoom: "ShowStage",
    path: ["ShowStage", "DiningArea", "Backstage", "EastHall", "EastCorner"],
    movementIntervalMinutes: 4,
    lastMoveMinute: 0
  },
  {
    id: "Chick",
    name: "Chick",
    currentRoom: "ShowStage",
    path: ["ShowStage", "DiningArea", "Kitchen", "EastHall", "EastCorner"],
    movementIntervalMinutes: 5,
    lastMoveMinute: 0
  }
];

const DOOR_ROOMS = {
  left: "WestCorner",
  right: "EastCorner"
};

function logMessage(message) {
  const timeStamp = formatTime(currentHour, currentMinute);
  const line = `[${timeStamp}] ${message}`;
  const p = document.createElement("div");
  p.textContent = line;
  officeLogEl.appendChild(p);
  officeLogEl.scrollTop = officeLogEl.scrollHeight;
}

function formatTime(hour, minute) {
  let displayHour = hour === 0 ? 12 : hour;
  let suffix = hour < 12 ? "AM" : "PM";
  const minuteStr = minute < 10 ? "0" + minute : minute;
  return `${displayHour}:${minuteStr} ${suffix}`;
}

function formatHourOnly(hour) {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

function updateHUD() {
  timeDisplayEl.textContent = formatTime(currentHour, currentMinute);
  powerDisplayEl.textContent = `Power: ${power.toFixed(1)}%`;
}

function updateDoorDisplay() {
  leftDoorStatusEl.textContent = `Status: ${leftDoorClosed ? "Closed" : "Open"}`;
  rightDoorStatusEl.textContent = `Status: ${rightDoorClosed ? "Closed" : "Open"}`;

  leftDoorStatusEl.classList.toggle("closed", leftDoorClosed);
  leftDoorStatusEl.classList.toggle("open", !leftDoorClosed);
  rightDoorStatusEl.classList.toggle("closed", rightDoorClosed);
  rightDoorStatusEl.classList.toggle("open", !rightDoorClosed);

  leftDoorButtonEl.textContent = leftDoorClosed ? "Open" : "Close";
  rightDoorButtonEl.textContent = rightDoorClosed ? "Open" : "Close";
}

function setCamera(camName) {
  currentCamera = camName;
  cameraActive = true;

  camButtonsEls.forEach(btn => {
    const name = btn.getAttribute("data-cam");
    btn.classList.toggle("active", name === currentCamera);
  });

  camLabelEl.textContent = getCameraLabel(camName);
  camDescriptionEl.textContent = ROOM_DESCRIPTIONS[camName];

  const animsHere = animatronics.filter(a => a.currentRoom === camName);
  camAnimatronicsEl.textContent =
    animsHere.length === 0
      ? "No animatronics currently visible."
      : `Animatronics detected: ${animsHere.map(a => a.name).join(", ")}`;
}

function getCameraLabel(camName) {
  const labels = {
    ShowStage: "CAM 1A - Show Stage",
    DiningArea: "CAM 1B - Dining Area",
    Backstage: "CAM 1C - Backstage",
    WestHall: "CAM 2A - West Hall",
    WestCorner: "CAM 2B - West Hall Corner",
    EastHall: "CAM 3A - East Hall",
    EastCorner: "CAM 3B - East Hall Corner",
    SupplyCloset: "CAM 5 - Supply Closet",
    Kitchen: "CAM 6 - Kitchen"
  };
  return labels[camName] || "CAM";
}

function tryMoveAnimatronics() {
  animatronics.forEach(anim => {
    const minutesSinceLastMove = totalMinutes() - anim.lastMoveMinute;
    if (minutesSinceLastMove >= anim.movementIntervalMinutes) {
      anim.lastMoveMinute = totalMinutes();
      moveAnimatronicOneStep(anim);
    }
  });
}

function totalMinutes() {
  return currentHour * 60 + currentMinute;
}

function moveAnimatronicOneStep(anim) {
  const currentIndex = anim.path.indexOf(anim.currentRoom);
  const nextIndex = Math.min(currentIndex + 1, anim.path.length - 1);
  const nextRoom = anim.path[nextIndex];

  if (nextRoom !== anim.currentRoom) {
    logMessage(`${anim.name} moves to ${nextRoom}.`);
    anim.currentRoom = nextRoom;

    if (currentCamera === nextRoom) {
      setCamera(nextRoom);
    }
  }
}

function checkForOfficeReach() {
  let reached = null;

  animatronics.forEach(anim => {
    if (anim.currentRoom === DOOR_ROOMS.left && !leftDoorClosed) reached = anim;
    if (anim.currentRoom === DOOR_ROOMS.right && !rightDoorClosed) reached = anim;
  });

  if (reached) {
    triggerGameOver(`${reached.name} calmly enters the office.`);
  }
}

function updatePower() {
  if (!gameRunning) return;

  let drain = BASE_POWER_DRAIN_PER_TICK;
  if (leftDoorClosed) drain += DOOR_POWER_DRAIN;
  if (rightDoorClosed) drain += DOOR_POWER_DRAIN;
  if (cameraActive) drain += CAMERA_POWER_DRAIN;

  power -= drain;
  if (power < 0) power = 0;

  updateHUD();

  if (power === 0) {
    logMessage("Power runs out. Everything goes quiet.");
    leftDoorClosed = false;
    rightDoorClosed = false;
    cameraActive = false;
    updateDoorDisplay();
  }
}

function tickTime() {
  if (!gameRunning) return;

  currentMinute += 1;
  if (currentMinute >= 60) {
    currentMinute = 0;
    currentHour += 1;
    logMessage(`Time advances to ${formatHourOnly(currentHour)}.`);
  }

  updateHUD();
  tryMoveAnimatronics();
  checkForOfficeReach();

  if (currentHour >= NIGHT_END_HOUR) {
    triggerNightComplete();
  }
}

function triggerGameOver(message) {
  gameRunning = false;
  stopMainLoop();
  stateOverlayEl.classList.remove("hidden");
  stateTextEl.textContent = "GAME OVER";
  restartButtonEl.classList.remove("hidden");
  logMessage(message);
}

function triggerNightComplete() {
  gameRunning = false;
  stopMainLoop();
  stateOverlayEl.classList.remove("hidden");
  stateTextEl.textContent = "6 AM - NIGHT COMPLETE";
  restartButtonEl.classList.remove("hidden");
  logMessage("Your shift ends peacefully.");
}

function startMainLoop() {
  if (mainTickIntervalId !== null) return;
  mainTickIntervalId = setInterval(() => {
    tickTime();
    updatePower();
  }, MINUTE_LENGTH_MS);
}

function stopMainLoop() {
  if (mainTickIntervalId !== null) {
    clearInterval(mainTickIntervalId);
    mainTickIntervalId = null;
  }
}

function resetAnimatronics() {
  animatronics.forEach(anim => {
    anim.currentRoom = anim.path[0];
    anim.lastMoveMinute = 0;
  });
}

function resetGameState() {
  currentHour = NIGHT_START_HOUR;
  currentMinute = 0;
  power = INITIAL_POWER;
  gameRunning = true;
  leftDoorClosed = false;
  rightDoorClosed = false;
  cameraActive = true;
  currentCamera = "ShowStage";

  officeLogEl.innerHTML = "";
  nightDisplayEl.textContent = "Night 1";
  updateHUD();
  updateDoorDisplay();
  setCamera("ShowStage");

  logMessage("Your calm overnight shift begins.");

  resetAnimatronics();
  startMainLoop();
}

function setupEventListeners() {
  leftDoorButtonEl.addEventListener("click", () => {
    if (!gameRunning) return;
    leftDoorClosed = !leftDoorClosed;
    updateDoorDisplay();
    logMessage(leftDoorClosed ? "Left door closed." : "Left door opened.");
  });

  rightDoorButtonEl.addEventListener("click", () => {
    if (!gameRunning) return;
    rightDoorClosed = !rightDoorClosed;
    updateDoorDisplay();
    logMessage(rightDoorClosed ? "Right door closed." : "Right door opened.");
  });

  camButtonsEls.forEach(btn => {
    btn.addEventListener("click", () => {
      if (!gameRunning) return;
      const cam = btn.getAttribute("data-cam");
      setCamera(cam);
      logMessage(`Switched to ${getCameraLabel(cam)}.`);
    });
  });

  restartButtonEl.addEventListener("click", () => {
    stateOverlayEl.classList.add("hidden");
    restartButtonEl.classList.add("hidden");
    resetGameState();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  nightDisplayEl = document.getElementById("night-display");
  timeDisplayEl = document.getElementById("time-display");
  powerDisplayEl = document.getElementById("power-display");

  leftDoorButtonEl = document.getElementById("left-door-button");
  rightDoorButtonEl = document.getElementById("right-door-button");
  leftDoorStatusEl = document.getElementById("left-door-status");
  rightDoorStatusEl = document.getElementById("right-door-status");

  officeLogEl = document.getElementById("office-log");
  camButtonsEls = Array.from(document.querySelectorAll(".cam-button"));
  camLabelEl = document.getElementById("cam-label");
  camDescriptionEl = document.getElementById("cam-description");
  camAnimatronicsEl = document.getElementById("cam-animatronics");

  stateOverlayEl = document.getElementById("state-overlay");
  stateTextEl = document.getElementById("state-text");
  restartButtonEl = document.getElementById("restart-button");

  setupEventListeners();
  resetGameState();
});