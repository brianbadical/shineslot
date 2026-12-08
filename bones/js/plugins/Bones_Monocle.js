/*:
 * @target MZ
 * @plugindesc v0.1 DRAFT - Monocle: switch between the stone world and the spirit world in the same room.
 * @author Bones McGee team
 *
 * @param unlockedSwitch
 * @text Switch: monocle works (ON after the twist)
 * @type switch
 * @default 21
 * @param activeSwitch
 * @text Switch: spirit view is ON right now
 * @type switch
 * @default 22
 * @param key
 * @text Key (keyboard)
 * @desc Key name mapped to the monocle. Default: pageup (Q).
 * @default pageup
 * @param toggleSe
 * @text Sound effect name
 * @default Flash2
 *
 * @command setSpirit
 * @text Set spirit view
 * @arg on
 * @type boolean
 * @default true
 *
 * @help
 * Press the monocle key on the map to flip the spirit view switch.
 *
 * How rooms use it (no extra art pipeline needed):
 *  - Events: give a page the condition "spirit view switch ON" for things
 *    that only exist on the spirit side (spirits, open doors, glowing paths),
 *    and a page with the switch OFF for stone-side things.
 *  - Event note tags (first page comment or event note):
 *      <SpiritOnly>   visible and solid only in spirit view
 *      <StoneOnly>    visible and solid only in stone view
 *  - Parallax rooms: if the map note has <SpiritParallax: filename>, the
 *    room's painted background swaps to that picture in spirit view.
 *  - Map note <NoMonocle> blocks it (cutscenes, the camp fire).
 *  - Screen gets a teal tint while spirit view is on.
 */
(() => {
  const NAME = "Bones_Monocle";
  const P = PluginManager.parameters(NAME);
  const UNLOCK = Number(P.unlockedSwitch), ACTIVE = Number(P.activeSwitch);
  const KEY = String(P.key || "pageup"), SE = String(P.toggleSe || "");
  const TINT_ON = [-40, 10, 20, 40], TINT_OFF = [0, 0, 0, 0];

  const mapTag = key => {
    const m = $dataMap && ($dataMap.note || "").match(new RegExp("<" + key + "(?::\\s*([^>]*))?>", "i"));
    return m ? (m[1] === undefined ? true : m[1].trim()) : null;
  };
  const spirit = () => $gameSwitches.value(ACTIVE);

  function setSpirit(on) {
    if (on === spirit()) return;
    $gameSwitches.setValue(ACTIVE, on);
    $gameScreen.startTint(on ? TINT_ON : TINT_OFF, 20);
    $gameScreen.startFlash([120, 255, 230, 120], 12);
    if (SE) AudioManager.playSe({ name: SE, volume: 70, pitch: on ? 120 : 90, pan: 0 });
    applyParallax();
    $gameMap.requestRefresh();
  }

  function applyParallax() {
    const sp = mapTag("SpiritParallax");
    if (!sp || sp === true) return;
    if ($gameMap._bonesStoneParallax === undefined) $gameMap._bonesStoneParallax = $dataMap.parallaxName;
    const name = spirit() ? sp : $gameMap._bonesStoneParallax;
    $gameMap.changeParallax(name, $gameMap._parallaxLoopX, $gameMap._parallaxLoopY, $gameMap._parallaxSx, $gameMap._parallaxSy);
  }

  const _setup = Game_Map.prototype.setup;
  Game_Map.prototype.setup = function(mapId) {
    this._bonesStoneParallax = undefined;
    _setup.call(this, mapId);
    if (spirit()) {
      if (mapTag("NoMonocle")) { $gameSwitches.setValue(ACTIVE, false); $gameScreen.startTint(TINT_OFF, 1); }
      else applyParallax();
    }
  };

  const _updateScene = Scene_Map.prototype.updateScene;
  Scene_Map.prototype.updateScene = function() {
    _updateScene.call(this);
    if (SceneManager.isSceneChanging() || $gameMap.isEventRunning() || $gameMessage.isBusy()) return;
    if (Input.isTriggered(KEY) && $gameSwitches.value(UNLOCK) && !mapTag("NoMonocle")) setSpirit(!spirit());
  };

  // <SpiritOnly> / <StoneOnly> events
  const eventMode = ev => {
    const note = ev.event().note || "";
    if (/<SpiritOnly>/i.test(note)) return "spirit";
    if (/<StoneOnly>/i.test(note)) return "stone";
    return null;
  };
  const hiddenNow = ev => {
    const m = eventMode(ev);
    return (m === "spirit" && !spirit()) || (m === "stone" && spirit());
  };
  const _isTransparent = Game_Event.prototype.isTransparent;
  Game_Event.prototype.isTransparent = function() { return hiddenNow(this) || _isTransparent.call(this); };
  const _isNormalPriority = Game_Event.prototype.isNormalPriority;
  Game_Event.prototype.isNormalPriority = function() { return !hiddenNow(this) && _isNormalPriority.call(this); };
  const _start = Game_Event.prototype.start;
  Game_Event.prototype.start = function() { if (!hiddenNow(this)) _start.call(this); };

  PluginManager.registerCommand(NAME, "setSpirit", args => setSpirit(args.on === "true"));
})();
