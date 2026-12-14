/*:
 * @target MZ
 * @plugindesc v0.1 DRAFT - Bones Core: bone slots, painted-room walls, battle portraits, HUD, bone drops, boss bone theft.
 * @author Bones McGee team
 *
 * @param hudSwitch
 * @text Switch: show the night / oil HUD on the map
 * @type switch
 * @default 5
 * @param oilVar
 * @type variable
 * @default 11
 * @param nightVar
 * @type variable
 * @default 12
 * @param lastNight
 * @type number
 * @default 5
 * @param foodItem
 * @text Food item (Howlers snatch it)
 * @type item
 * @default 1
 *
 * @help
 * Load this AFTER Bones_BoneSwap and Bones_Talk.
 *
 * BONE SLOTS: Equipment types must be 1 Unused, 2 Skull, 3 Left Arm,
 * 4 Right Arm, 5 Ribs, 6 Legs. Actor 1 has the five bone slots; nobody else
 * has equipment. An arm bone (type 3) also fits the Right Arm slot.
 *
 * PAINTED ROOMS: a map with <Painted> in its note uses a painted parallax
 * picture. You can walk only on tiles painted with REGION 1 (R tab in the
 * map editor). Everything else is a wall.
 *
 * BATTLE PORTRAITS: actor note <Bust: PictureName>. A bone (armor) with
 * <Bust: PictureName> changes Bones's portrait while he wears it.
 *
 * ENEMY note tags:
 *   <Bone: 12, 60>     drops armor 12, 60% of the time. The first one of each
 *                      kind you beat always drops it. A monster you talked
 *                      down hands it over 30% of the time.
 *   <StealEvery: 4> <StealMax: 3> <WornHp: 12>
 *                      Boss: every 4th turn it takes one of Bones's swapped
 *                      bones and wears it (+2 Attack). Hits land on the worn
 *                      bone first; after 12 damage it pops loose, goes back
 *                      on Bones, and the boss loses its balance for a turn.
 * SKILL note tag (enemy skills):  <StealFood>  takes one food item on a hit.
 */
(() => {
  const NAME = "Bones_Core";
  const P = PluginManager.parameters(NAME);
  const HUD_SW = Number(P.hudSwitch || 5), OIL = Number(P.oilVar || 11), NIGHT = Number(P.nightVar || 12);
  const LAST = Number(P.lastNight || 5), FOOD = Number(P.foodItem || 1);
  const BONES_ID = 1, STUN = 13;
  const tag = (obj, key) => {
    const m = obj && obj.note && obj.note.match(new RegExp("<" + key + "(?::\\s*([^>]*))?>", "i"));
    return m ? (m[1] === undefined ? true : m[1].trim()) : null;
  };

  // ---------------------------------------------------------------- bone slots
  const fits = (item, slotType) => !item || item.etypeId === slotType || (item.etypeId === 3 && slotType === 4);
  Game_Actor.prototype.equipSlots = function() { return this.actorId() === BONES_ID ? [2, 3, 4, 5, 6] : []; };
  Game_Actor.prototype.changeEquip = function(slotId, item) {
    if (this.tradeItemWithParty(item, this.equips()[slotId]) && fits(item, this.equipSlots()[slotId])) {
      this._equips[slotId].setObject(item);
      this.refresh();
    }
  };
  Game_Actor.prototype.releaseUnequippableItems = function(forcing) {
    for (;;) {
      const slots = this.equipSlots(), equips = this.equips();
      let changed = false;
      for (let i = 0; i < equips.length; i++) {
        const item = equips[i];
        if (item && (!this.canEquip(item) || !fits(item, slots[i]))) {
          if (!forcing) this.tradeItemWithParty(null, item);
          this._equips[i].setObject(null);
          changed = true;
        }
      }
      if (!changed) break;
    }
  };
  Window_EquipItem.prototype.includes = function(item) {
    if (item === null) return true;
    return this._actor && DataManager.isArmor(item) && fits(item, this.etypeId()) && this._actor.canEquip(item);
  };
  // No MP or TP in this game: show only HP.
  Window_StatusBase.prototype.placeBasicGauges = function(actor, x, y) { this.placeGauge(actor, "hp", x, y); };

  // ---------------------------------------------------------------- painted rooms
  const painted = () => !!($dataMap && /<Painted>/i.test($dataMap.note || ""));
  const _isPassable = Game_Map.prototype.isPassable;
  Game_Map.prototype.isPassable = function(x, y, d) {
    if (painted()) return this.regionId(x, y) === 1;
    return _isPassable.call(this, x, y, d);
  };

  // ---------------------------------------------------------------- map HUD
  class Window_BonesHud extends Window_Base {
    constructor() { super(new Rectangle(8, 8, 330, 60)); this.opacity = 160; this._last = ""; this.refresh(); }
    update() {
      super.update();
      this.visible = $gameSwitches.value(HUD_SW) && !$gameMessage.isBusy();
      const key = $gameVariables.value(NIGHT) + "/" + $gameVariables.value(OIL);
      if (key !== this._last) { this._last = key; this.refresh(); }
    }
    refresh() {
      this.contents.clear();
      this.contents.fontSize = 22;
      const n = $gameVariables.value(NIGHT), oil = $gameVariables.value(OIL);
      this.changeTextColor(n >= LAST ? ColorManager.crisisColor() : ColorManager.normalColor());
      this.drawText("Night " + n + " of " + LAST, 4, 0, 160);
      this.changeTextColor(oil <= 10 ? ColorManager.crisisColor() : ColorManager.normalColor());
      this.drawText("Oil " + oil, 170, 0, 120, "right");
    }
  }
  const _createAllWindows = Scene_Map.prototype.createAllWindows;
  Scene_Map.prototype.createAllWindows = function() {
    _createAllWindows.call(this);
    this._bonesHud = new Window_BonesHud();
    this.addWindow(this._bonesHud);
  };

  // ---------------------------------------------------------------- battle portraits
  const bustName = actor => {
    let name = tag(actor.actor(), "Bust");
    for (const e of actor.equips()) { const b = e && tag(e, "Bust"); if (b && b !== true) { name = b; break; } }
    return name && name !== true ? name : null;
  };
  const _createLower = Spriteset_Battle.prototype.createLowerLayer;
  Spriteset_Battle.prototype.createLowerLayer = function() {
    _createLower.call(this);
    this._bonesBusts = [];
    $gameParty.battleMembers().forEach((actor, i) => {
      const s = new Sprite();
      s.anchor.set(0.5, 1);
      s.scale.set(0.62, 0.62);
      s.x = i % 2 === 0 ? 170 + 150 * Math.floor(i / 2) : Graphics.width - 170 - 150 * Math.floor(i / 2);
      s.y = Graphics.height - 170;
      s._actor = actor; s._bust = null; s._shake = 0;
      this._battleField.addChild(s);
      this._bonesBusts.push(s);
    });
  };
  const _ssUpdate = Spriteset_Battle.prototype.update;
  Spriteset_Battle.prototype.update = function() {
    _ssUpdate.call(this);
    for (const s of this._bonesBusts || []) {
      const name = bustName(s._actor);
      if (name !== s._bust) { s._bust = name; s.bitmap = name ? ImageManager.loadPicture(name) : null; }
      const hp = s._actor.hp;
      if (s._hp !== undefined && hp < s._hp) s._shake = 18;
      s._hp = hp;
      const base = s._baseX === undefined ? (s._baseX = s.x) : s._baseX;
      s.x = base + (s._shake > 0 ? Math.round(Math.sin(s._shake * 2.2) * 6) : 0);
      if (s._shake > 0) s._shake--;
      const tone = s._actor.isDead() ? [0, 0, 0, 255] : s._shake > 0 ? [90, -30, -30, 0] : [0, 0, 0, 0];
      s.setColorTone(tone);
      s.opacity = s._actor.isDead() ? 120 : 255;
    }
  };

  // ---------------------------------------------------------------- bone drops
  Game_System.prototype.bonesBeaten = function() { return this._bonesBeaten || (this._bonesBeaten = {}); };
  const _makeDropItems = Game_Enemy.prototype.makeDropItems;
  Game_Enemy.prototype.makeDropItems = function() {
    const drops = _makeDropItems.call(this);
    const t = tag(this.enemy(), "Bone");
    if (t && t !== true) {
      const [id, pct] = t.split(",").map(s => Number(s.trim()));
      const seen = $gameSystem.bonesBeaten();
      let chance = this._talkedDown ? 30 : seen[this.enemyId()] ? (pct || 100) : 100;
      if (!this._talkedDown) seen[this.enemyId()] = true;
      if (Math.random() * 100 < chance && $dataArmors[id]) drops.push($dataArmors[id]);
    }
    return drops;
  };

  // ---------------------------------------------------------------- Howlers snatch food
  const _apply = Game_Action.prototype.apply;
  Game_Action.prototype.apply = function(target) {
    _apply.call(this, target);
    const user = this.subject(), food = $dataItems[FOOD];
    if (user.isEnemy() && target.isActor() && target.result().isHit() && tag(this.item(), "StealFood") && $gameParty.hasItem(food)) {
      $gameParty.loseItem(food, 1);
      BattleManager._logWindow?.push("addText", user.name() + " snatches a " + food.name + "!");
    }
  };

  // ---------------------------------------------------------------- boss bone theft
  const stealRule = enemy => {
    const every = Number(tag(enemy.enemy(), "StealEvery") || 0);
    return every ? { every, max: Number(tag(enemy.enemy(), "StealMax") || 99), hp: Number(tag(enemy.enemy(), "WornHp") || 12) } : null;
  };
  const _endTurn = BattleManager.endTurn;
  BattleManager.endTurn = function() {
    for (const enemy of $gameTroop.aliveMembers()) {
      const rule = stealRule(enemy);
      if (!rule || enemy._worn || (enemy._steals || 0) >= rule.max) continue;
      if ($gameTroop.turnCount() === 0 || $gameTroop.turnCount() % rule.every !== 0) continue;
      const bones = $gameActors.actor(BONES_ID);
      if (!bones || bones.isDead() || !$gameParty.battleMembers().includes(bones)) continue;
      const slots = bones.equips().map((e, i) => (e && !tag(e, "OwnBone") ? i : -1)).filter(i => i >= 0);
      if (!slots.length) continue;
      const slot = slots[Math.randomInt(slots.length)], bone = bones.equips()[slot];
      bones.changeEquip(slot, null);
      $gameParty.loseItem(bone, 1);
      enemy._worn = { id: bone.id, slot, hp: rule.hp };
      enemy._steals = (enemy._steals || 0) + 1;
      SoundManager.playEnemyAttack();
      this._logWindow.push("addText", enemy.name() + " snatches the " + bone.name + " and wears it!");
      this._logWindow.push("addText", "Hit it to knock the bone loose.");
      this._logWindow.push("wait"); this._logWindow.push("wait"); this._logWindow.push("clear");
    }
    _endTurn.call(this);
  };
  const giveBack = enemy => {
    const w = enemy._worn; if (!w) return;
    enemy._worn = null;
    const bone = $dataArmors[w.id], bones = $gameActors.actor(BONES_ID);
    $gameParty.gainItem(bone, 1);
    if (bones && !bones.equips()[w.slot]) bones.changeEquip(w.slot, bone);
  };
  const _execHp = Game_Action.prototype.executeHpDamage;
  Game_Action.prototype.executeHpDamage = function(target, value) {
    if (target.isEnemy() && target._worn && value > 0) {
      const w = target._worn, name = $dataArmors[w.id].name;
      w.hp -= value;
      _execHp.call(this, target, 0);
      const log = BattleManager._logWindow;
      if (w.hp <= 0) {
        giveBack(target);
        target.addState(STUN);
        log?.push("addText", "The " + name + " pops loose! Bones catches it.");
      } else {
        log?.push("addText", "The stolen " + name + " takes the hit. It wobbles.");
      }
      return;
    }
    _execHp.call(this, target, value);
  };
  const _paramPlus = Game_Enemy.prototype.paramPlus;
  Game_Enemy.prototype.paramPlus = function(paramId) {
    return _paramPlus.call(this, paramId) + (paramId === 2 && this._worn ? 2 : 0);
  };
  const _die = Game_Enemy.prototype.die;
  Game_Enemy.prototype.die = function() { _die.call(this); giveBack(this); };
  // If the fight ends any other way (escape, loss), the bone still comes back.
  const _endBattle = BattleManager.endBattle;
  BattleManager.endBattle = function(result) {
    $gameTroop.members().forEach(giveBack);
    _endBattle.call(this, result);
  };

  // ---- menu portraits: HDLayout asks for drawActorPicture (from the ActorPictures plugin, which is off).
  // Draw our own battle portrait there instead, so the menu, skill, equip and status screens work.
  // HDLayout lays the menu out as tall cards (name on top, class and HP at the bottom): one row of four.
  Window_MenuStatus.prototype.maxCols = function() { return 4; };
  Window_MenuStatus.prototype.numVisibleRows = function() { return 1; };
  if (!Window_Base.prototype.drawActorPicture) {
    Window_Base.prototype.drawActorPicture = function(actor, x, y, width, height) {
      const name = actor && bustName(actor);
      if (!name || name === true) return;
      const bmp = ImageManager.loadPicture(name), win = this, target = this.contents;
      bmp.addLoadListener(() => {
        if (win.contents !== target || !bmp.width) return;
        const s = Math.min(width / bmp.width, height / bmp.height);
        const dw = Math.floor(bmp.width * s), dh = Math.floor(bmp.height * s);
        target.blt(bmp, 0, 0, bmp.width, bmp.height, x + Math.floor((width - dw) / 2), y + height - dh, dw, dh);
      });
    };
  }

  // ---------------------------------------------------------------- talking portraits + readable text
  // (Brian 2026-12-08: waist-up portrait of the speaker over the dialog box; bigger, bolder text for phones.)
  const TALK_FONT = 34, TALK_LINE = 46, TALK_WIDTH = 1120;
  const TALK_PICS = { "Pepper": "Pepper_Battle", "Hollis": "Hollis", "Mother Pell": "MotherPell", "Sweet Lou": "SweetLou",
                      "Ada": "Ada", "Ike": "Ike", "Professor Quill": "Quill", "Dovie": "Dovie",
                      "Curator Whitlock": "Curator", "Delivery Boy": "DeliveryBoy", "Barnaby": "Barnaby" };
  const talkPicture = name => {
    if (name === "Bones") return bustName($gameActors.actor(1));
    return TALK_PICS[name] || null;
  };
  Window_Message.prototype.lineHeight = function() { return TALK_LINE; };
  const _msgReset = Window_Message.prototype.resetFontSettings;
  Window_Message.prototype.resetFontSettings = function() {
    _msgReset.call(this);
    this.contents.fontSize = TALK_FONT; this.contents.fontBold = true; this.contents.outlineWidth = 5;
  };
  const _nameReset = Window_NameBox.prototype.resetFontSettings;
  Window_NameBox.prototype.resetFontSettings = function() {
    _nameReset.call(this);
    this.contents.fontSize = 30; this.contents.fontBold = true; this.contents.outlineWidth = 5;
  };
  Window_NameBox.prototype.lineHeight = function() { return 42; };
  const _choiceReset = Window_ChoiceList.prototype.resetFontSettings;
  Window_ChoiceList.prototype.resetFontSettings = function() {
    _choiceReset.call(this);
    this.contents.fontSize = 30; this.contents.fontBold = true; this.contents.outlineWidth = 5;
  };
  Window_ChoiceList.prototype.lineHeight = function() { return 44; };
  Scene_Message.prototype.messageWindowRect = function() {
    const ww = Math.min(TALK_WIDTH, Graphics.boxWidth);
    const wh = 4 * TALK_LINE + $gameSystem.windowPadding() * 2 + 8;
    return new Rectangle((Graphics.boxWidth - ww) / 2, 0, ww, wh);
  };
  const _msgCreateAll = Scene_Message.prototype.createAllWindows;
  Scene_Message.prototype.createAllWindows = function() {
    _msgCreateAll.call(this);
    if (this instanceof Scene_Battle) return;          // battles already show the party's portraits
    this._talkSprite = new Sprite(); this._talkSprite.visible = false; this._talkName = null;
    this.addChildAt(this._talkSprite, Math.max(0, this.children.indexOf(this._windowLayer)));
  };
  const _msgUpdate = Scene_Message.prototype.update;
  Scene_Message.prototype.update = function() {
    _msgUpdate.call(this);
    const s = this._talkSprite, w = this._messageWindow;
    if (!s || !w) return;
    const pic = w.isOpen() && $gameMessage.positionType() === 2 && $gameMessage.background() === 0 ? talkPicture($gameMessage.speakerName()) : null;
    if (!pic) { if (w.isClosed() || !$gameMessage.isBusy() || $gameMessage.speakerName() === "" ) s.visible = false; return; }
    if (pic !== this._talkName) { this._talkName = pic; s.bitmap = ImageManager.loadPicture(pic); }
    const b = s.bitmap; if (!b || !b.isReady()) { s.visible = false; return; }
    const fh = Math.floor(b.height * 0.6);                 // waist up
    s.setFrame(0, 0, b.width, fh);
    const lx = this._windowLayer.x, ly = this._windowLayer.y;
    s.x = lx + w.x + w.width - b.width - 28; s.y = ly + w.y - fh + 10;
    s.visible = true;
  };

  // ---- Badical Studios logo splash: about 2 seconds on black before the title, any click, tap or key skips it
  function Scene_BadicalSplash() { this.initialize(...arguments); }
  Scene_BadicalSplash.prototype = Object.create(Scene_Base.prototype);
  Scene_BadicalSplash.prototype.constructor = Scene_BadicalSplash;
  Scene_BadicalSplash.prototype.create = function() {
    Scene_Base.prototype.create.call(this);
    this._t0 = Date.now(); this._done = false;
    const box = document.createElement("div");
    box.id = "badicalSplash";
    box.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;background:#000;z-index:99;display:flex;align-items:center;justify-content:center;";
    const v = document.createElement("video");
    v.muted = true; v.autoplay = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", "");
    v.style.cssText = "width:min(100vw,100vh);height:min(100vw,100vh);max-width:720px;max-height:720px;object-fit:contain;background:#000;";
    for (const [src, type] of [["movies/BadicalSplash.webm", "video/webm"], ["movies/BadicalSplash.mp4", "video/mp4"]]) {
      const so = document.createElement("source"); so.src = src; so.type = type; v.appendChild(so);
    }
    const end = () => { this._done = true; };
    v.addEventListener("ended", end); v.addEventListener("error", end);
    v.lastElementChild.addEventListener("error", end);   // no source could be played
    for (const ev of ["mousedown", "touchstart", "keydown"]) box.addEventListener(ev, e => { e.preventDefault(); end(); });
    this._key = () => end(); document.addEventListener("keydown", this._key);
    box.appendChild(v); document.body.appendChild(box); this._box = box;
    const pr = v.play(); if (pr && pr.catch) pr.catch(end);
  };
  Scene_BadicalSplash.prototype.update = function() {
    Scene_Base.prototype.update.call(this);
    if (this._left) return;
    const ms = Date.now() - this._t0;
    if (this._done || ms > 2600 || Input.isTriggered("ok") || Input.isTriggered("cancel") || TouchInput.isTriggered()) {
      this._left = true; Input.clear(); TouchInput.clear(); SceneManager.goto(Scene_Title);
    }
  };
  Scene_BadicalSplash.prototype.terminate = function() {
    Scene_Base.prototype.terminate.call(this);
    document.removeEventListener("keydown", this._key);
    if (this._box && this._box.parentNode) this._box.parentNode.removeChild(this._box);
  };
  window.Scene_BadicalSplash = Scene_BadicalSplash;
  const _bootNormal = Scene_Boot.prototype.startNormalGame;
  Scene_Boot.prototype.startNormalGame = function() {
    _bootNormal.call(this);
    if (!/[?&]nosplash/.test(location.search)) SceneManager.goto(Scene_BadicalSplash);
  };
})();
