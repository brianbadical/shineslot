/*:
 * @target MZ
 * @plugindesc v0.1 DRAFT - Bones's Museum: collectibles, display slots, boss trophies with perks.
 * @author Bones McGee team
 *
 * @param perkSlots
 * @text Trophy perks active at once
 * @type number
 * @default 3
 * @param countVar
 * @text Variable: pieces on display (for villager comments)
 * @type variable
 * @default 0
 *
 * @command add
 * @text Add a piece to the museum
 * @arg id
 * @text Piece id (from the list in this file)
 * @type string
 *
 * @command open
 * @text Open the museum screen
 *
 * @command has
 * @text Check a piece
 * @arg id
 * @type string
 * @arg switchId
 * @type switch
 *
 * @help
 * Pieces are defined in PIECES below (id, name, set, examine line, and for
 * trophies a perk). Events call "add" when Bones finds something.
 * The museum screen lists sets, shows found/total, and lets the player pick
 * which trophies' perks are active (up to perkSlots; Dad's Empty Case adds 1).
 *
 * Perks are read by code with $gameSystem.museumPerk("id"), or applied here
 * for the simple ones (damage vs <Guardian>, repair discount, etc.).
 * Full sets set a switch (setSwitch) so events can hand out the set reward.
 */
(() => {
  const NAME = "Bones_Museum";
  const P = PluginManager.parameters(NAME);
  const SLOTS = Number(P.perkSlots || 3), COUNT_VAR = Number(P.countVar || 0);

  // type: trophy | relic | journal | rubbing | keepsake | oddity
  const PIECES = [
    { id: "crown", type: "trophy", name: "Cracked Golden Crown", text: "A crown for a head with too many jaws. It's my size. I checked.", perk: "guardian_dmg" },
    { id: "winch_hook", type: "trophy", name: "Winch Hook", text: "The way out, for someone. Now it holds my spare ascot.", perk: "camp_trip" },
    { id: "first_tablet", type: "trophy", name: "The First Tablet", text: "It says McGee. It has said McGee for a very long time.", perk: "guardian_talk" },
    { id: "broken_chain", type: "trophy", name: "The Broken Chain", text: "I keep it where the freed ones can see it's broken.", perk: "guardian_assist" },
    { id: "empty_case", type: "trophy", name: "Dad's Empty Case", text: "SPECIMEN 1. I'm leaving it empty on purpose.", perk: "extra_slot" },
    { id: "journal_1", type: "journal", name: "Journal: Night 1", text: "\"The guardians didn't attack me. They bowed.\"" },
    { id: "journal_2", type: "journal", name: "Journal: Gardens", text: "\"They built gardens. Monsters don't garden.\"" },
    { id: "journal_3", type: "journal", name: "Journal: the Hall", text: "\"We are one of them, Barnaby. You and me both.\"" },
    { id: "journal_4", type: "journal", name: "Journal: Sorry", text: "\"I should have taught you to be proud.\"" },
    { id: "glove", type: "keepsake", name: "Pepper's Glove", text: "She says she doesn't need it back. She checks on it daily." },
    { id: "whistle", type: "keepsake", name: "Ship's Whistle", text: "Do not blow near the parrot." },
    { id: "calling_card", type: "keepsake", name: "V. Vance, Acquisitions", text: "There's a price pencilled on the back. For the card." },
    { id: "chalk", type: "keepsake", name: "Stub of Chalk", text: "One mark left in it. Hollis says to save it." },
    { id: "tuning_fork", type: "keepsake", name: "Mother Pell's Tuning Fork", text: "It hums when I walk past. Rude." },
    { id: "price_tag", type: "keepsake", name: "Price Tag", text: "It just says \"?\". Lou says that's the price." },
    { id: "drawing", type: "keepsake", name: "Ada's Drawing", text: "The monocle is bigger than my head. Accurate, emotionally." },
    { id: "rubbing_family", type: "rubbing", name: "The Crossed-out Word", text: "\"Family.\" Crossed out. Written back in." },
    { id: "toast", type: "keepsake", name: "Burned Toast", text: "Under glass. Father's recipe." },
    { id: "pay_stub", type: "keepsake", name: "Gus's Pay Stub", text: "\"Hazard pay: none.\"" },
    { id: "friends_trust", type: "keepsake", name: "A Friend's Trust", text: "An empty stand. The best piece in the collection." },
    { id: "stick", type: "oddity", name: "Very Chewed Stick", text: "On loan from Button. Terms unclear." },
    { id: "pot", type: "oddity", name: "Cracked Pot", text: "Ancient pottery. Or a modern pot that had a hard life." }
  ];
  const BY_ID = Object.fromEntries(PIECES.map(p => [p.id, p]));
  const SET_SWITCH = { trophy: 0, journal: 0, keepsake: 0, rubbing: 0, relic: 0, oddity: 0 }; // fill with switch ids

  Game_System.prototype.museum = function() {
    if (!this._museum) this._museum = { have: {}, perks: [] };
    return this._museum;
  };
  Game_System.prototype.museumHas = function(id) { return !!this.museum().have[id]; };
  Game_System.prototype.museumCount = function() { return Object.keys(this.museum().have).length; };
  Game_System.prototype.museumPerkSlots = function() {
    return SLOTS + (this.museum().perks.includes("extra_slot") || this.museumHas("empty_case") ? 1 : 0);
  };
  Game_System.prototype.museumPerk = function(perk) { return this.museum().perks.includes(perk); };
  Game_System.prototype.museumAdd = function(id) {
    const p = BY_ID[id];
    if (!p || this.museumHas(id)) return false;
    const m = this.museum();
    m.have[id] = true;
    if (p.perk && m.perks.length < this.museumPerkSlots()) m.perks.push(p.perk);
    if (COUNT_VAR) $gameVariables.setValue(COUNT_VAR, this.museumCount());
    const set = PIECES.filter(q => q.type === p.type);
    if (set.every(q => m.have[q.id]) && SET_SWITCH[p.type]) $gameSwitches.setValue(SET_SWITCH[p.type], true);
    return true;
  };

  // ---- simple perks applied here
  const _makeDamageValue = Game_Action.prototype.makeDamageValue;
  Game_Action.prototype.makeDamageValue = function(target, critical) {
    let v = _makeDamageValue.call(this, target, critical);
    if (this.subject().isActor() && target.isEnemy() && /<Guardian>/i.test(target.enemy().note || "") &&
        $gameSystem.museumPerk("guardian_dmg")) v = Math.round(v * 1.05);
    return v;
  };

  // ---- museum screen
  class Window_MuseumList extends Window_Selectable {
    initialize(rect) { super.initialize(rect); this.refresh(); this.select(0); this.activate(); }
    maxItems() { return PIECES.length; }
    piece(i) { return PIECES[i === undefined ? this.index() : i]; }
    drawItem(i) {
      const p = PIECES[i], r = this.itemLineRect(i), have = $gameSystem.museumHas(p.id);
      this.changePaintOpacity(have);
      const on = p.perk && $gameSystem.museumPerk(p.perk);
      this.drawText((on ? "★ " : "") + (have ? p.name : "? ? ?"), r.x, r.y, r.width);
      this.changePaintOpacity(true);
    }
    updateHelp() {
      const p = this.piece();
      const have = p && $gameSystem.museumHas(p.id);
      this._helpWindow.setText(have ? p.text + (p.perk ? "\n(OK: turn its perk on or off)" : "") : "An empty stand, waiting.");
    }
  }

  class Scene_Museum extends Scene_MenuBase {
    create() {
      super.create();
      this.createHelpWindow();
      const y = this.mainAreaTop();
      const rect = new Rectangle(0, y, Graphics.boxWidth, this.mainAreaHeight());
      this._list = new Window_MuseumList(rect);
      this._list.setHelpWindow(this._helpWindow);
      this._list.setHandler("ok", this.onOk.bind(this));
      this._list.setHandler("cancel", this.popScene.bind(this));
      this.addWindow(this._list);
    }
    onOk() {
      const p = this._list.piece(), m = $gameSystem.museum();
      if (p.perk && p.perk !== "extra_slot" && $gameSystem.museumHas(p.id)) {
        const i = m.perks.indexOf(p.perk);
        if (i >= 0) m.perks.splice(i, 1);
        else if (m.perks.length < $gameSystem.museumPerkSlots()) m.perks.push(p.perk);
        else SoundManager.playBuzzer();
        this._list.refresh();
      }
      this._list.activate();
    }
  }
  window.Scene_Museum = Scene_Museum;

  PluginManager.registerCommand(NAME, "add", args => {
    if ($gameSystem.museumAdd(args.id)) $gameMessage.add(`\\C[14]${BY_ID[args.id].name}\\C[0] goes in the museum.`);
  });
  PluginManager.registerCommand(NAME, "open", () => SceneManager.push(Scene_Museum));
  PluginManager.registerCommand(NAME, "has", args => {
    $gameSwitches.setValue(Number(args.switchId), $gameSystem.museumHas(args.id));
  });
})();
