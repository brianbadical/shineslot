/*:
 * @target MZ
 * @plugindesc v0.1 DRAFT - Talk: a battle command that can end a fight with words.
 * @author Bones McGee team
 *
 * @param talkStatParam
 * @text Talk stat source
 * @desc Which actor param is "Talk" (7 = Luck). Bones' bones change it with normal Traits.
 * @type number
 * @default 7
 *
 * @param guardianSwitch
 * @text Switch: guardians can be talked to (after the twist)
 * @type switch
 * @default 0
 *
 * @param friendVar
 * @text Variable: monsters talked down (count)
 * @type variable
 * @default 0
 *
 * @help
 * Adds "Talk" to the actor command window for actors with <CanTalk> in
 * their note. Roll: d20 + (Talk - 10) vs the enemy's Talk DC.
 *
 * ENEMY note tags:
 *   <TalkDC: 17>            how hard it is (no tag = can't be talked to)
 *   <TalkHook: compliment its posture>   shown as the line Bones tries
 *   <TalkWin: It straightens up, confused, and steps aside.>
 *   <TalkFail: It hisses. Posture remains excellent.>
 *   <Guardian>              only talkable when the guardian switch is ON
 *   <TalkEase: 2>           each failed try lowers the DC by this (default 1)
 *
 * A talked-down enemy leaves the battle (no bone drop, but it is counted
 * in the "friends" variable and remembered by enemy ID for later scenes:
 * $gameSystem.wasTalkedDown(enemyId)). The battle ends when all enemies
 * are beaten or talked down; it still counts as a win.
 */
(() => {
  const NAME = "Bones_Talk";
  const P = PluginManager.parameters(NAME);
  const STAT = Number(P.talkStatParam || 7);
  const G_SW = Number(P.guardianSwitch || 0);
  const F_VAR = Number(P.friendVar || 0);

  const tag = (obj, key) => {
    const m = obj && obj.note && obj.note.match(new RegExp("<" + key + "(?::\\s*([^>]*))?>", "i"));
    return m ? (m[1] === undefined ? true : m[1].trim()) : null;
  };

  Game_System.prototype.talkedDown = function() {
    if (!this._talkedDown) this._talkedDown = {};
    return this._talkedDown;
  };
  Game_System.prototype.wasTalkedDown = function(enemyId) { return !!this.talkedDown()[enemyId]; };

  Game_Enemy.prototype.talkDC = function() {
    const e = this.enemy();
    const dc = tag(e, "TalkDC");
    if (!dc || dc === true) return null;
    if (tag(e, "Guardian") && G_SW && !$gameSwitches.value(G_SW)) return null;
    return Number(dc) - (this._talkEase || 0);
  };

  // ---- command window
  const _makeCommandList = Window_ActorCommand.prototype.makeCommandList;
  Window_ActorCommand.prototype.makeCommandList = function() {
    _makeCommandList.call(this);
    if (this._actor && tag(this._actor.actor(), "CanTalk")) {
      const any = $gameTroop.aliveMembers().some(e => e.talkDC() !== null);
      this.addCommand("Talk", "talk", any);
    }
  };

  const _createActorCommandWindow = Scene_Battle.prototype.createActorCommandWindow;
  Scene_Battle.prototype.createActorCommandWindow = function() {
    _createActorCommandWindow.call(this);
    this._actorCommandWindow.setHandler("talk", this.commandTalk.bind(this));
  };

  Scene_Battle.prototype.commandTalk = function() {
    this._bonesTalking = true;
    this.startEnemySelection();
  };

  const _onEnemyOk = Scene_Battle.prototype.onEnemyOk;
  Scene_Battle.prototype.onEnemyOk = function() {
    if (!this._bonesTalking) return _onEnemyOk.call(this);
    this._bonesTalking = false;
    const actor = BattleManager.actor();
    const enemy = this._enemyWindow.enemy();
    this._enemyWindow.hide();
    actor._talkTarget = enemy.index();
    const action = BattleManager.inputtingAction();
    action.setGuard();               // uses the turn, takes less damage while talking
    action._bonesTalk = true;
    this.selectNextCommand();
  };

  const _onEnemyCancel = Scene_Battle.prototype.onEnemyCancel;
  Scene_Battle.prototype.onEnemyCancel = function() {
    if (this._bonesTalking) {
      this._bonesTalking = false;
      this._enemyWindow.hide();
      this._actorCommandWindow.activate();
      return;
    }
    _onEnemyCancel.call(this);
  };

  // ---- resolve the talk when the action runs
  const _startAction = BattleManager.startAction;
  BattleManager.startAction = function() {
    const subject = this._subject;
    const action = subject.currentAction();
    if (action && action._bonesTalk && subject.isActor()) {
      const enemy = $gameTroop.members()[subject._talkTarget];
      if (enemy && enemy.isAlive() && enemy.talkDC() !== null) resolveTalk(subject, enemy, this._logWindow);
    }
    _startAction.call(this);
  };

  function resolveTalk(actor, enemy, log) {
    const e = enemy.enemy();
    const hook = tag(e, "TalkHook");
    if (hook && hook !== true) log.push("addText", `${actor.name()} tries to ${hook}.`);
    const roll = Math.randomInt(20) + 1 + (actor.param(STAT) - 10);
    if (roll >= enemy.talkDC()) {
      const win = tag(e, "TalkWin");
      log.push("addText", win && win !== true ? win : `${enemy.name()} calms down and leaves.`);
      $gameSystem.talkedDown()[enemy.enemyId()] = true;
      if (F_VAR) $gameVariables.setValue(F_VAR, $gameVariables.value(F_VAR) + 1);
      enemy._talkedDown = true;
      enemy.hide();                   // hidden enemies don't count as alive: battle can end
    } else {
      const fail = tag(e, "TalkFail");
      log.push("addText", fail && fail !== true ? fail : `${enemy.name()} isn't listening. Yet.`);
      const ease = tag(e, "TalkEase");
      enemy._talkEase = (enemy._talkEase || 0) + (ease && ease !== true ? Number(ease) : 1);
    }
  }

  // Talked-down enemies give no drops or exp.
  const _exp = Game_Enemy.prototype.exp;
  Game_Enemy.prototype.exp = function() { return this._talkedDown ? 0 : _exp.call(this); };
  const _drops = Game_Enemy.prototype.makeDropItems;
  Game_Enemy.prototype.makeDropItems = function() { return this._talkedDown ? [] : _drops.call(this); };
  const _dead = Game_Troop.prototype.deadMembers;
  Game_Troop.prototype.deadMembers = function() {
    return _dead.call(this).concat(this.members().filter(m => m._talkedDown && !m.isDead()));
  };
})();
