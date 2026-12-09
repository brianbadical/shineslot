/*:
 * @target MZ
 * @plugindesc v0.1 DRAFT - Bone Swap: bone slots, cracking/breaking, bone drops, field checks.
 * @author Bones McGee team
 *
 * @param crackThreshold
 * @text Heavy hit (% of max HP)
 * @desc A hit dealing at least this % of max HP may crack a bone.
 * @type number
 * @default 20
 *
 * @param crackChance
 * @text Crack chance (%)
 * @type number
 * @default 35
 *
 * @param crackedStateId
 * @text "Cracked bone" state ID (optional icon/status)
 * @type state
 * @default 0
 *
 * @command checkField
 * @text Check field bone
 * @desc Sets a switch ON if the actor has an unbroken bone with this field use.
 * @arg actorId
 * @type actor
 * @default 1
 * @arg field
 * @text Field use (e.g. climb_vines, cross_pits, skull_toss)
 * @type string
 * @arg switchId
 * @type switch
 *
 * @command repairAll
 * @text Repair all bones (bone-setter)
 * @arg actorId
 * @type actor
 * @default 1
 *
 * @help
 * SETUP (Database):
 *  - Equipment Types: 1 Skull, 2 Left Arm, 3 Right Arm, 4 Ribs, 5 Legs.
 *  - Each bone is an ARMOR in one of those types. Use normal Traits for
 *    stats and "Add Skill" so the bone gives its skill. MZ handles the swap.
 *  - Note tags on a bone armor:
 *      <BoneField: climb_vines>     field use for checkField
 *      <BoneSturdy: 50>             % less likely to crack (Golem Ribs etc.)
 *  - Note tags on an ENEMY:
 *      <BoneDrop: 12>               armor ID dropped when beaten (always)
 *      <RareBoneDrop: 15, 25>       armor ID, % chance
 *      <StealBone>                  boss steals a bone on its crit hits
 *
 * CRACK / BREAK: a heavy hit picks a random equipped bone. First it CRACKS
 * (its param bonuses are halved). A cracked bone hit again BREAKS: it is
 * unequipped and kept as "<name> (broken)" until the bone-setter repairs it.
 * Own bones (armor with <OwnBone>) can crack but never break.
 */
(() => {
  const NAME = "Bones_BoneSwap";
  const P = PluginManager.parameters(NAME);
  const TH = Number(P.crackThreshold || 20) / 100;
  const CH = Number(P.crackChance || 35) / 100;
  const CRACK_STATE = Number(P.crackedStateId || 0);

  const tag = (obj, key) => {
    const m = obj && obj.note && obj.note.match(new RegExp("<" + key + "(?::\\s*([^>]*))?>", "i"));
    return m ? (m[1] === undefined ? true : m[1].trim()) : null;
  };

  // ---- per-actor bone condition: { slotIndex: "cracked" } ; broken = unequipped + flagged in party list
  Game_Actor.prototype.boneState = function() {
    if (!this._boneState) this._boneState = {};
    return this._boneState;
  };
  Game_Actor.prototype.isBoneCracked = function(slot) { return this.boneState()[slot] === "cracked"; };

  // Cracked bones give half their param bonus.
  const _paramPlus = Game_Actor.prototype.paramPlus;
  Game_Actor.prototype.paramPlus = function(paramId) {
    let v = _paramPlus.call(this, paramId);
    this.equips().forEach((item, slot) => {
      if (item && this.isBoneCracked(slot)) v -= Math.trunc(item.params[paramId] / 2);
    });
    return v;
  };

  Game_Actor.prototype.equippedBoneSlots = function() {
    return this.equips().map((e, i) => (e ? i : -1)).filter(i => i >= 0);
  };

  Game_Actor.prototype.damageBone = function() {
    const slots = this.equippedBoneSlots();
    if (!slots.length) return null;
    const slot = slots[Math.randomInt(slots.length)];
    const bone = this.equips()[slot];
    const sturdy = Number(tag(bone, "BoneSturdy") || 0) / 100;
    if (Math.random() < sturdy) return null;
    if (!this.isBoneCracked(slot)) {
      this.boneState()[slot] = "cracked";
      if (CRACK_STATE) this.addState(CRACK_STATE);
      return { slot, bone, result: "cracked" };
    }
    if (tag(bone, "OwnBone")) return null;
    delete this.boneState()[slot];
    $gameParty.addBrokenBone(bone.id);
    this.changeEquip(slot, null);           // returns item to inventory...
    $gameParty.loseItem(bone, 1);           // ...so remove it: it's broken now
    return { slot, bone, result: "broken" };
  };

  Game_Actor.prototype.repairAllBones = function() {
    this._boneState = {};
    if (CRACK_STATE) this.removeState(CRACK_STATE);
  };

  // ---- broken bones list (repair at bone-setter puts them back in inventory)
  Game_Party.prototype.brokenBones = function() {
    if (!this._brokenBones) this._brokenBones = [];
    return this._brokenBones;
  };
  Game_Party.prototype.addBrokenBone = function(id) { this.brokenBones().push(id); };
  Game_Party.prototype.repairBrokenBones = function() {
    this.brokenBones().forEach(id => this.gainItem($dataArmors[id], 1));
    this._brokenBones = [];
  };

  // ---- heavy hits crack bones (actor targets only)
  const _execDamage = Game_Action.prototype.executeHpDamage;
  Game_Action.prototype.executeHpDamage = function(target, value) {
    _execDamage.call(this, target, value);
    if (!target.isActor() || value <= 0) return;
    if (value < target.mhp * TH || Math.random() >= CH) return;
    const res = target.damageBone();
    if (res) {
      const word = res.result === "cracked" ? "cracked!" : "BROKE!";
      AudioManager.playSe({ name: "Bones_Crack", volume: 90, pitch: res.result === "cracked" ? 100 : 80, pan: 0 });
      BattleManager._logWindow?.push("addText", `${target.name()}'s ${res.bone.name} ${word}`);
    }
  };

  // ---- boss bone steal on critical hits (<StealBone>)
  const _apply = Game_Action.prototype.apply;
  Game_Action.prototype.apply = function(target) {
    _apply.call(this, target);
    const user = this.subject();
    if (!user.isEnemy() || !target.isActor() || !target.result().critical) return;
    if (!tag(user.enemy(), "StealBone")) return;
    const slots = target.equippedBoneSlots();
    if (!slots.length) return;
    const slot = slots[Math.randomInt(slots.length)];
    const bone = target.equips()[slot];
    target.changeEquip(slot, null);
    $gameParty.loseItem(bone, 1);
    (user._stolenBones = user._stolenBones || []).push(bone.id);
    BattleManager._logWindow?.push("addText", `${user.name()} snatched ${bone.name}!`);
  };

  // Stolen bones come back when the thief is beaten.
  const _die = Game_Enemy.prototype.die;
  Game_Enemy.prototype.die = function() {
    _die.call(this);
    (this._stolenBones || []).forEach(id => $gameParty.gainItem($dataArmors[id], 1));
    this._stolenBones = [];
  };

  // ---- bone drops
  const _makeDrops = Game_Enemy.prototype.makeDropItems;
  Game_Enemy.prototype.makeDropItems = function() {
    const drops = _makeDrops.call(this);
    const d = tag(this.enemy(), "BoneDrop");
    if (d && d !== true) drops.push($dataArmors[Number(d)]);
    const r = tag(this.enemy(), "RareBoneDrop");
    if (r && r !== true) {
      const [id, pct] = r.split(",").map(s => Number(s.trim()));
      if (Math.random() * 100 < pct) drops.push($dataArmors[id]);
    }
    return drops;
  };

  // ---- plugin commands
  PluginManager.registerCommand(NAME, "checkField", args => {
    const a = $gameActors.actor(Number(args.actorId));
    const ok = !!a && a.equips().some((e, slot) =>
      e && String(tag(e, "BoneField") || "").toLowerCase() === args.field.toLowerCase());
    $gameSwitches.setValue(Number(args.switchId), ok);
  });
  PluginManager.registerCommand(NAME, "repairAll", args => {
    const a = $gameActors.actor(Number(args.actorId));
    if (a) a.repairAllBones();
    $gameParty.repairBrokenBones();
  });
})();
