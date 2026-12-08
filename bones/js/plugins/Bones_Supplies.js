/*:
 * @target MZ
 * @plugindesc v0.2 DRAFT - Supplies and nights: torch oil, darkness, rest = next night.
 * @author Bones McGee team
 *
 * @param oilVar
 * @text Torch oil variable
 * @type variable
 * @default 11
 * @param oilMax
 * @type number
 * @default 100
 * @param stepsPerOil
 * @text Steps per 1 oil (in dark maps)
 * @type number
 * @default 8
 * @param nightVar
 * @text Night count variable
 * @type variable
 * @default 12
 * @param lastNight
 * @type number
 * @default 15
 * @param finalCommonEvent
 * @text Common event when the last night ends
 * @type common_event
 * @default 0
 * @param darkEncounterBoost
 * @text Encounter rate x when oil is 0
 * @type number
 * @decimals 1
 * @default 2.5
 *
 * @command rest
 * @text Rest (end the night)
 * @desc Heals party, advances night, runs a common event for the new night.
 * @arg nightCommonEvent
 * @text Common event that rebuilds the temple for the new night
 * @type common_event
 * @default 0
 *
 * @command refillOil
 * @arg amount
 * @type number
 * @default 25
 *
 * @help
 * Map note tag <Dark> : torch oil drains while walking. At 0 oil the screen
 * dims and encounters get more frequent (darkEncounterBoost).
 * Food = normal healing items. Bone repairs = Bones_BoneSwap "repairAll".
 * Temple changes each night: give each changing event a page conditioned on
 * the night variable (>= N), or use the night common event to flip switches.
 */
(() => {
  const NAME = "Bones_Supplies";
  const P = PluginManager.parameters(NAME);
  const OIL = Number(P.oilVar), MAX = Number(P.oilMax), SPO = Number(P.stepsPerOil);
  const NIGHT = Number(P.nightVar), LAST = Number(P.lastNight);
  const FINAL_CE = Number(P.finalCommonEvent), BOOST = Number(P.darkEncounterBoost);

  const isDark = () => !!($dataMap && /<Dark>/i.test($dataMap.note || ""));
  const oil = () => $gameVariables.value(OIL);

  let steps = 0;
  const _incSteps = Game_Party.prototype.increaseSteps;
  Game_Party.prototype.increaseSteps = function() {
    _incSteps.call(this);
    if (!isDark() || oil() <= 0) return;
    if (++steps >= SPO) {
      steps = 0;
      $gameVariables.setValue(OIL, Math.max(0, oil() - 1));
      if (oil() === 10) $gameMessage.add("The torch sputters. Oil is running low.");
      if (oil() === 0) $gameMessage.add("The torch goes out.");
    }
  };

  const _encRate = Game_Player.prototype.encounterProgressValue;
  Game_Player.prototype.encounterProgressValue = function() {
    const v = _encRate.call(this);
    return isDark() && oil() <= 0 ? v * BOOST : v;
  };

  // Dim the screen in dark maps with no oil (simple tint; swap for a light-radius plugin later).
  const _mapUpdate = Scene_Map.prototype.update;
  Scene_Map.prototype.update = function() {
    _mapUpdate.call(this);
    const want = isDark() && oil() <= 0;
    const key = $gameMap.mapId() + ":" + want;
    if (key !== this._bonesDim) {
      const first = this._bonesDim === undefined;
      this._bonesDim = key;
      // Map note <Tint: r,g,b,gray> is the room's normal mood; no oil makes it much darker.
      const m = ($dataMap.note || "").match(/<Tint:\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*>/i);
      const base = m ? [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] : [0, 0, 0, 0];
      const tone = want ? [base[0] - 110, base[1] - 110, base[2] - 80, Math.min(255, base[3] + 50)] : base;
      $gameScreen.startTint(tone, first ? 1 : 30);
    }
  };

  PluginManager.registerCommand(NAME, "refillOil", args => {
    $gameVariables.setValue(OIL, Math.min(MAX, oil() + Number(args.amount)));
  });

  PluginManager.registerCommand(NAME, "rest", args => {
    $gameParty.members().forEach(a => a.recoverAll());
    const n = $gameVariables.value(NIGHT) + 1;
    $gameVariables.setValue(NIGHT, n);
    const ce = n > LAST ? FINAL_CE : Number(args.nightCommonEvent);
    if (ce) $gameTemp.reserveCommonEvent(ce);
  });
})();
