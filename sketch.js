// Sour Mouse - Interactive Map
//
// Controls:
//   move the mouse  = flashlight in the dark room
//   click a dot     = open a photo, video or music clip in the side panel
//   1, 2, 3         = before the show / during the show / regular hours
//   H               = heat map on/off
//   A               = show the whole heat map in the dark (not just under the flashlight)
//   F               = lights on/off
//   E               = coord mode (shows x and y pos)
//   Esc             = close the side panel


// ---------- SIZES ----------
let planX = 30;      // where the floor plan starts on the canvas // these are the top left of the floor pan
let planY = 80;
let planW = 840;     // floor plan size (the images are 1400 x 1000)
let planH = 600;

let panelX = 895;    // side panel for the annotati0ons
let panelY = 80;
let panelW = 330;
let panelH = 600;


// ---------- IMAGES AND DATA ----------
let planImg;
let darknessImg;
let glowImg;
let heatBefore;
let heatDuring;
let heatRegular;
let data;
let hotspots = [];


// ---------- SETTINGS ----------
let mode = "before";        // "before", "during" or "regular"
let modeNames  = ["before", "during", "regular"];
let modeLabels = ["Before the show", "During the show", "Regular hours"];

let heatOn = true;
let fullHeat = false;       // true = the whole heat map shows, even in the dark room
let lightsOn = true;
let editMode = false;
let selected = null;        // the hotspot that is open in the side panel
let photoBig = false;       // true = the open photo or video is shown large over the whole canvas
let lastClickX = -100;      // for edit mode
let lastClickY = -100;

// how strong each heat map is right now (0 = hidden, 215 = full)
let fadeBefore = 215;
let fadeDuring = 0;
let fadeRegular = 0;


// ---------- DARKNESS ----------
let flashlightSize = 100;   // size of the light around the cursor
let revealFade = 40;        // hotspots fade in over this many pixels at the flashlight's edge
let darkLayer; // to overlay to act as the darkness (just use opacity)
let heatLayer; // heat maps are drawn here first, then cut down to the flashlight


// =====================================================
function preload() {
  planImg = loadImage("assets/floorplan.png");
  darknessImg = loadImage("assets/darkness.png");
  glowImg = loadImage("assets/light_glow.png");
  data = loadJSON("hotspots.json");
}


function setup() {
  let canvas = createCanvas(1250, 740);
  if (select("#app")) {
    canvas.parent("app");    // put the canvas inside <main id="app"> in index.html
  }

  textFont("Helvetica");
  textAlign(LEFT, TOP);

  // Heat maps are loaded here instead of preload,
  // so the sketch still runs if one of them is missing.
  heatBefore = loadImage("assets/heat_before.png");
  heatDuring = loadImage("assets/heat_during.png");
  heatRegular = loadImage("assets/heat_regular.png");

  // Load the photo or music for every hotspot
  hotspots = data.hotspots;
  for (let i = 0; i < hotspots.length; i++) {
    let h = hotspots[i];
    if (h.type == "photo") {
      h.img = loadImage(h.file);
    }
    if (h.type == "music") {
      h.sound = loadSound(h.file);
    }
  }

  darkLayer = createGraphics(planW, planH);
  heatLayer = createGraphics(planW, planH);
}


// =====================================================
function draw() {
  background(10);

  updateFades();

  push();
  translate(planX, planY);   // from here on, (0, 0) is the top-left of the floor plan

  if (lightsOn) {
    image(glowImg, 0, 0, planW, planH);
  }
  image(planImg, 0, 0, planW, planH);

  if (lightsOn && editMode == false) {
    drawDarkness();
  }
  if (heatOn) {
    drawHeat();
  }
  drawHotspots();
  if (editMode) {
    drawEditCrosshair();
  }

  pop();

  drawButtons();
  drawPanel();
  drawHelpText();

  if (photoBig) {
    drawBigPhoto();
  }
}


// ---------- DARK ROOM AND FLASHLIGHT ----------
function drawDarkness() {
  let mx = mouseX - planX;
  let my = mouseY - planY;

  darkLayer.clear();
  darkLayer.image(darknessImg, 0, 0, planW, planH);   // dark everywhere except the lights

  // cut a soft hole around the mouse
  darkLayer.noStroke();
  darkLayer.erase(70);
  for (let i = 6; i >= 0; i--) {
    darkLayer.circle(mx, my, flashlightSize + i * 20);
  }
  darkLayer.noErase();

  image(darkLayer, 0, 0);
}


// ---------- HEAT MAPS ----------
function updateFades() {
  fadeBefore = lerp(fadeBefore, targetFade("before"), 0.08);
  fadeDuring = lerp(fadeDuring, targetFade("during"), 0.08);
  fadeRegular = lerp(fadeRegular, targetFade("regular"), 0.08);
}

function targetFade(name) {
  if (mode == name) {
    return 215;
  }
  return 0;
}

function drawHeat() {
  heatLayer.clear();
  drawOneHeatMap(heatBefore, fadeBefore);
  drawOneHeatMap(heatDuring, fadeDuring);
  drawOneHeatMap(heatRegular, fadeRegular);

  // in the dark room, keep the heat map only inside the flashlight
  if (lightsOn && editMode == false && fullHeat == false) {
    let mx = mouseX - planX;
    let my = mouseY - planY;
    let inner = flashlightSize / 2;
    let outer = inner + revealFade;

    let ctx = heatLayer.drawingContext;
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";   // keep only what's under the shape below
    let glow = ctx.createRadialGradient(mx, my, inner, mx, my, outer);
    glow.addColorStop(0, "rgba(0, 0, 0, 1)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, planW, planH);
    ctx.restore();
  }

  image(heatLayer, 0, 0);
}

function drawOneHeatMap(img, amount) {
  // skip it if it's faded out or the image didn't load
  if (amount < 1 || img.width <= 1) {
    return;
  }
  heatLayer.tint(255, amount);
  heatLayer.image(img, 0, 0, planW, planH);
  heatLayer.noTint();
}


// ---------- HOTSPOTS ----------
function isVisible(h) {
  if (editMode) {
    return true;
  }
  if (h.modes == undefined) {
    return true;           // no "modes" in the JSON = always visible
  }
  return h.modes.includes(mode);
}

function typeColor(type) {
  if (type == "photo") {
    return color(120, 190, 255);
  }
  if (type == "music") {
    return color(255, 120, 160);
  }
  if (type == "video") {
    return color(140, 230, 150);
  }
  return color(200);   // unknown type: gray
}

// How visible a hotspot is: 255 inside the flashlight, 0 in the dark
function hotspotBrightness(h, d) {
  // with the lights off or in edit mode, the room isn't dark, so show everything
  if (lightsOn == false || editMode) {
    return 255;
  }
  // the open hotspot stays visible
  if (h == selected) {
    return 255;
  }
  let edge = flashlightSize / 2;
  return map(d, edge, edge + revealFade, 255, 0, true);
}

function drawHotspots() {
  let mx = mouseX - planX;
  let my = mouseY - planY;

  for (let i = 0; i < hotspots.length; i++) {
    let h = hotspots[i];
    if (isVisible(h) == false) {
      continue;
    }

    let x = h.x * planW;
    let y = h.y * planH;
    let d = dist(mx, my, x, y);

    // hidden in the dark until the flashlight reaches it
    let brightness = hotspotBrightness(h, d);
    if (brightness < 1) {
      continue;
    }
    let c = typeColor(h.type);
    c.setAlpha(brightness);

    // outer ring
    noFill();
    stroke(c);
    strokeWeight(1.5);
    circle(x, y, 22);

    // dot
    noStroke();
    fill(c);
    if (d < 16 || h == selected) {
      circle(x, y, 13);
    } else {
      circle(x, y, 9);
    }

    // label
    if (d < 16 || editMode) {
      let label = h.title;
      if (editMode) {
        label = h.title + "  (" + h.x + ", " + h.y + ")";
      }
      textSize(12);
      textAlign(LEFT, CENTER);
      fill(0, 180);
      rect(x + 14, y - 10, textWidth(label) + 12, 20, 4);
      fill(240);
      text(label, x + 20, y);
      textAlign(LEFT, TOP);
    }
  }
}

function findHotspot(mx, my) {
  for (let i = 0; i < hotspots.length; i++) {
    let h = hotspots[i];
    if (isVisible(h) && dist(mx, my, h.x * planW, h.y * planH) < 16) {
      return h;
    }
  }
  return null;
}


// ---------- EDIT MODE ----------
function drawEditCrosshair() {
  let mx = mouseX - planX;
  let my = mouseY - planY;
  if (mx < 0 || mx > planW || my < 0 || my > planH) {
    return;
  }

  stroke(0, 255, 180, 120);
  strokeWeight(1);
  line(mx, 0, mx, planH);
  line(0, my, planW, my);

  noStroke();
  fill(0, 255, 180);
  textSize(12);
  text("x: " + nf(mx / planW, 1, 3) + "  y: " + nf(my / planH, 1, 3), mx + 8, my - 20);

  noFill();
  stroke(0, 255, 180);
  circle(lastClickX, lastClickY, 16);
}


// ---------- OPEN AND CLOSE ----------
// Music and video only play while their hotspot is open
function openHotspot(h) {
  closeHotspot();
  selected = h;
  if (h.type == "music" && h.sound.isLoaded()) {
    h.sound.play();
  }
  if (h.type == "video") {
    // videos are big files, so each one loads the first time it's opened
    if (h.video == undefined) {
      h.video = createVideo(h.file);
      h.video.hide();   // hide the HTML video, we draw it on the canvas instead
    }
    h.video.time(0);
    h.video.play();
  }
}

function closeHotspot() {
  photoBig = false;
  if (selected != null && selected.type == "music") {
    selected.sound.stop();
  }
  if (selected != null && selected.type == "video") {
    selected.video.stop();
  }
  selected = null;
}


// ---------- BUTTONS AND TEXT ----------
function drawButtons() {
  textSize(13);
  textAlign(CENTER, CENTER);

  for (let i = 0; i < 3; i++) {
    let bx = 30 + i * 160;
    if (mode == modeNames[i]) {
      fill(255);
      stroke(255);
    } else {
      fill(20);
      stroke(80);
    }
    rect(bx, 30, 150, 30, 15);

    noStroke();
    if (mode == modeNames[i]) {
      fill(10);
    } else {
      fill(200);
    }
    text(modeLabels[i], bx + 75, 45);
  }

  textAlign(LEFT, TOP);
}

function drawPanel() {
  let x = panelX + 18;      // text starts inside the panel
  let y = panelY + 18;
  let w = panelW - 36;

  noStroke();
  fill(22);
  rect(panelX, panelY, panelW, panelH, 6);

  // nothing selected: show the welcome text
  if (selected == null) {
    fill(235);
    textSize(20);
    text("Sour Mouse", x, y);

    fill(150);
    textSize(12);
    text("Lower East Side", x, y + 30, w);

    fill(200);
    textSize(13);
    text("Move your cursor to light up the room. " +
         "Click a dot to open a photo, video or music clip.\n\n" +
         "Use the buttons above to see how the room changes before the show, " +
         "during the show, and during regular hours.", x, y + 75, w);

    // legend
    let types = ["photo", "video", "music"];
    for (let i = 0; i < types.length; i++) {
      let ly = panelY + panelH - 95 + i * 24;
      fill(typeColor(types[i]));
      circle(x + 5, ly + 7, 10);
      fill(180);
      textSize(12);
      text(types[i], x + 18, ly);
    }

    // heat map legend, next to the type legend
    let heatX = x + 130;
    let heatLevels = ["low", "medium", "high"];
    let heatColors = [color(250, 240, 190), color(250, 175, 110), color(195, 75, 70)];
    for (let i = 0; i < heatLevels.length; i++) {
      let ly = panelY + panelH - 95 + i * 24;
      fill(heatColors[i]);
      rect(heatX, ly + 2, 16, 10, 3);
      fill(180);
      textSize(12);
      text(heatLevels[i] + " heat", heatX + 24, ly);
    }
    if (heatOn == false) {
      fill(110);
      textSize(11);
      text("(heat map off: H)", heatX, panelY + panelH - 117);
    }
    return;
  }

  // a hotspot is selected
  fill(typeColor(selected.type));
  textSize(11);
  text(selected.type.toUpperCase(), x, y);

  fill(240);
  textSize(18);
  text(selected.title, x, y + 18, w);

  let mediaY = y + 54;
  let textY = mediaY;

  if (selected.type == "photo" || selected.type == "video") {
    drawPhoto(selected, x, mediaY, w, 220);
    textY = mediaY + 236;
  }
  if (selected.type == "music") {
    drawMusicBox(selected, x, mediaY, w, 60);
    textY = mediaY + 76;
  }

  fill(200);
  textSize(13);
  text(selected.caption, x, textY, w);
/////////////////////////////////////////////////////////////
  fill(110);
  textSize(11);
  if (selected.type == "photo" || selected.type == "video") {
    text("Click the " + selected.type + " to see it bigger. Esc to close.", x, panelY + panelH - 28);
  } else {
    text("Esc or click empty floor to close", x, panelY + panelH - 28);
  }
}

// ---------- PHOTO AND VIDEO HELPERS ----------
// Is the photo or video ready to draw?
function mediaReady(h) {
  if (h.type == "photo") {
    return h.img.width > 1;
  }
  if (h.type == "video") {
    return h.video != undefined && h.video.elt.readyState >= 2;
  }
  return false;
}

// The thing to draw: the photo, or the current frame of the video
function mediaPicture(h) {
  if (h.type == "video") {
    return h.video;
  }
  return h.img;
}

// The original width and height of the photo or video
function mediaWidth(h) {
  if (h.type == "video") {
    return h.video.elt.videoWidth;
  }
  return h.img.width;
}

function mediaHeight(h) {
  if (h.type == "video") {
    return h.video.elt.videoHeight;
  }
  return h.img.height;
}

// Is the mouse over the photo or video in the side panel?
function mouseOverPanelPhoto() {
  if (selected == null || mediaReady(selected) == false) {
    return false;
  }
  let x = panelX + 18;
  let y = panelY + 18 + 54;
  let w = panelW - 36;
  return mouseX > x && mouseX < x + w && mouseY > y && mouseY < y + 220;
}

// The open photo or video, as large as it fits on the canvas
function drawBigPhoto() {
  noStroke();
  fill(0, 230);
  rect(0, 0, width, height);

  let maxW = width - 60;
  let maxH = height - 90;
  let scale = min(maxW / mediaWidth(selected), maxH / mediaHeight(selected));
  let imgW = mediaWidth(selected) * scale;
  let imgH = mediaHeight(selected) * scale;
  image(mediaPicture(selected), (width - imgW) / 2, 30 + (maxH - imgH) / 2, imgW, imgH);

  fill(160);
  textSize(12);
  textAlign(CENTER, TOP);
  text(selected.title, width / 2, height - 45);
  textAlign(LEFT, TOP);
}
////////////////////////////////
function drawPhoto(h, x, y, w, boxH) {
  fill(8);
  rect(x, y, w, boxH, 4);

  if (mediaReady(h)) {
    // fit the photo or video inside the box
    let scale = min(w / mediaWidth(h), boxH / mediaHeight(h));
    let imgW = mediaWidth(h) * scale;
    let imgH = mediaHeight(h) * scale;
    image(mediaPicture(h), x + (w - imgW) / 2, y + (boxH - imgH) / 2, imgW, imgH);
  } else {
    // not loaded yet, or the file is missing
    let message = "Add photo:\n" + h.file;
    if (h.type == "video") {
      message = "Loading video...\n" + h.file;
    }
    fill(120);
    textSize(12);
    textAlign(CENTER, CENTER);
    text(message, x + w / 2, y + boxH / 2);
    textAlign(LEFT, TOP);
  }
}

// A simple box that says if the music is playing
function drawMusicBox(h, x, y, w, boxH) {
  fill(8);
  rect(x, y, w, boxH, 4);

  let message = "Add audio:\n" + h.file;
  if (h.sound.isLoaded()) {
    if (h.sound.isPlaying()) {
      message = "Playing";
    } else {
      message = "Finished";
    }
  }

  fill(120);
  textSize(12);
  textAlign(CENTER, CENTER);
  text(message, x + w / 2, y + boxH / 2);
  textAlign(LEFT, TOP);
}

function drawHelpText() {
  fill(110);
  textSize(11);
  text("1 / 2 / 3  time   H  heat on/off     A  full heat map     F  lights on/off     E  coords     Esc  close",
       planX, height - 40);
}


// ---------- MOUSE AND KEYS ----------
function changeMode(newMode) {
  mode = newMode;
  if (selected != null && isVisible(selected) == false) {
    closeHotspot();
  }
}

function mousePressed() {
  userStartAudio();   // browsers only allow sound after a click

  // the big photo is open: any click closes it
  if (photoBig) {
    photoBig = false;
    return;
  }

  // click the photo in the side panel to see it bigger
  if (mouseOverPanelPhoto()) {
    photoBig = true;
    return;
  }

  // time-of-night buttons
  for (let i = 0; i < 3; i++) {
    let bx = 30 + i * 160;
    if (mouseX > bx && mouseX < bx + 150 && mouseY > 30 && mouseY < 60) {
      changeMode(modeNames[i]);
      return;
    }
  }

  // clicks on the floor plan
  let mx = mouseX - planX;
  let my = mouseY - planY;
  if (mx < 0 || mx > planW || my < 0 || my > planH) {
    return;
  }

  if (editMode) {
    lastClickX = mx;
    lastClickY = my;
    print('"x": ' + nf(mx / planW, 1, 3) + ', "y": ' + nf(my / planH, 1, 3));
    return;
  }

  let clicked = findHotspot(mx, my);
  if (clicked != null) {
    openHotspot(clicked);
  } else {
    closeHotspot();
  }
}

function keyPressed() {
  if (key == "1") changeMode("before");
  if (key == "2") changeMode("during");
  if (key == "3") changeMode("regular");
  if (key == "h" || key == "H") heatOn = !heatOn;
  if (key == "a" || key == "A") fullHeat = !fullHeat;
  if (key == "f" || key == "F") lightsOn = !lightsOn;
  if (key == "e" || key == "E") editMode = !editMode;
  if (keyCode == ESCAPE) {
    if (photoBig) {
      photoBig = false;   // first Esc closes the big photo
    } else {
      closeHotspot();
    }
  }
}
