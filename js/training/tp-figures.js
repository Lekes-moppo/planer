/* =========================================================
   Trainingsplaner – animierte Übungsfiguren
   Strichmännchen aus Gelenkpunkten. Jede Figur hat 2+ Haltungen,
   zwischen denen per SVG-Animation (SMIL, läuft offline ohne Bibliothek)
   hin und her gewechselt wird.

   Gelenke: h Kopf, n Hals/Schulter, m Rückenmitte, p Hüfte,
            e1/w1 Ellbogen/Hand vorn, e2/w2 Ellbogen/Hand hinten,
            k1/f1 Knie/Fuß vorn,      k2/f2 Knie/Fuß hinten
   Zeichenfläche 120 × 100, Boden bei y = 90. Blickrichtung meist nach rechts.
   ========================================================= */
const TP_STAND = { h:[60,15], n:[60,25], m:[60,39], p:[60,53], e1:[62,39], w1:[63,52], e2:[58,39], w2:[57,52], k1:[62,71], f1:[63,89], k2:[58,71], f2:[57,89] };
const tpP = (base, ch) => ({ ...base, ...ch });

// Hohe Stütz-Position (für Liegestütze, Bergsteiger)
const TP_HIGHPLANK = { h:[93,58], n:[84,64], m:[67,70], p:[50,76], e1:[85,76], w1:[86,89], e2:[83,76], w2:[84,89], k1:[34,82], f1:[18,88], k2:[33,83], f2:[17,89] };
// Vierfüßlerstand
const TP_QUAD = { h:[87,57], n:[78,64], m:[62,65], p:[46,66], e1:[78,76], w1:[78,89], e2:[76,76], w2:[76,89], k1:[47,88], f1:[28,89], k2:[45,88], f2:[26,89] };
// Rückenlage für Dead Bug
const TP_DB = { h:[18,82], n:[28,86], m:[42,87], p:[56,87], e1:[29,72], w1:[29,58], e2:[27,72], w2:[27,58], k1:[58,69], f1:[76,69], k2:[56,70], f2:[74,70] };

const TP_FIGS = {
  plank: { name:'Unterarmstütz', dur:3.5, hint:'Körper wie ein Brett, Bauch fest, Po nicht nach oben.', poses:[
    { h:[96,66], n:[86,72], m:[68,76], p:[50,80], e1:[86,89], w1:[100,89], e2:[84,89], w2:[98,89], k1:[32,84], f1:[14,88], k2:[32,85], f2:[14,89] },
    { h:[96,65.5], n:[86,72], m:[68,75], p:[50,78.5], e1:[86,89], w1:[100,89], e2:[84,89], w2:[98,89], k1:[32,83.5], f1:[14,88], k2:[32,84.5], f2:[14,89] } ] },
  sideplank: { name:'Seitstütz', dur:3, sides:true, hint:'Hüfte hoch, Schulter über dem Ellbogen.', poses:[
    { h:[90,62], n:[80,68], m:[64,74], p:[48,79], e1:[81,54], w1:[82,40], e2:[80,88], w2:[86,89], k1:[32,84], f1:[16,88], k2:[33,85], f2:[17,89] },
    { h:[90,61], n:[80,68], m:[64,71], p:[48,74], e1:[81,54], w1:[82,40], e2:[80,88], w2:[86,89], k1:[32,81], f1:[16,88], k2:[33,82], f2:[17,89] } ] },
  bridge: { name:'Brücke', dur:2.6, hint:'Fersen in den Boden, Hüfte hoch, Po anspannen.', poses:[
    { h:[18,83], n:[28,86], m:[41,87], p:[54,87], e1:[40,89], w1:[54,89], e2:[39,89], w2:[53,89], k1:[70,70], f1:[80,88], k2:[68,71], f2:[78,89] },
    { h:[18,83], n:[28,85], m:[42,77], p:[56,69], e1:[40,89], w1:[54,89], e2:[39,89], w2:[53,89], k1:[73,64], f1:[80,88], k2:[71,65], f2:[78,89] } ] },
  deadbug: { name:'Dead Bug', dur:4, hint:'Rücken bleibt am Boden, Arm und Bein gegengleich langsam strecken.', poses:[
    TP_DB,
    tpP(TP_DB, { e1:[16,79], w1:[4,76], k2:[73,81], f2:[91,85] }),
    TP_DB,
    tpP(TP_DB, { e2:[16,80], w2:[4,77], k1:[74,80], f1:[92,84] }),
    TP_DB ] },
  birddog: { name:'Vierfüßlerstand diagonal', dur:3.2, sides:true, hint:'Arm und gegenüberliegendes Bein strecken, Rücken gerade.', poses:[
    TP_QUAD,
    tpP(TP_QUAD, { h:[88,56], e1:[92,61], w1:[106,58], k2:[29,65], f2:[11,64] }),
    TP_QUAD ] },
  hollow: { name:'Hollow Hold', dur:3, hint:'Lendenwirbel an den Boden drücken, Arme und Beine lang.', poses:[
    { h:[34,76], n:[43,82], m:[57,90], p:[71,86], e1:[31,74], w1:[19,70], e2:[32,75], w2:[20,71], k1:[87,80], f1:[103,75], k2:[86,81], f2:[102,76] },
    { h:[34,74], n:[43,80], m:[57,90], p:[71,86], e1:[31,72], w1:[19,67], e2:[32,73], w2:[20,68], k1:[87,78], f1:[103,72], k2:[86,79], f2:[102,73] } ] },
  climber: { name:'Bergsteiger', dur:0.9, hint:'Knie zügig im Wechsel zur Brust, Hüfte bleibt unten.', poses:[
    tpP(TP_HIGHPLANK, { k1:[66,80], f1:[54,88] }),
    tpP(TP_HIGHPLANK, { k2:[66,81], f2:[54,89] }),
    tpP(TP_HIGHPLANK, { k1:[66,80], f1:[54,88] }) ] },
  pushup: { name:'Liegestütze', dur:2.2, hint:'Körper gerade, Ellbogen leicht nach hinten statt zur Seite. Gern auf den Knien.', poses:[
    TP_HIGHPLANK,
    { h:[93,75], n:[84,80], m:[67,82], p:[50,84], e1:[73,80], w1:[86,89], e2:[71,81], w2:[84,89], k1:[34,86], f1:[18,88], k2:[33,87], f2:[17,89] },
    TP_HIGHPLANK ] },
  squat: { name:'Kniebeugen', dur:2.6, hint:'Ganzer Fuß am Boden, Knie in Richtung Zehen, Brust aufrecht.', poses:[
    tpP(TP_STAND, { e1:[66,37], w1:[72,48], e2:[64,37], w2:[70,48] }),
    { h:[71,36], n:[65,44], m:[55,54], p:[45,64], e1:[78,45], w1:[92,44], e2:[76,46], w2:[90,45], k1:[64,66], f1:[62,89], k2:[62,67], f2:[59,89] },
    tpP(TP_STAND, { e1:[66,37], w1:[72,48], e2:[64,37], w2:[70,48] }) ] },
  lunge: { name:'Ausfallschritte im Wechsel', dur:4, hint:'Großer Schritt, vorderes Knie bleibt über dem Fuß, hinteres Knie fast zum Boden.', poses:[
    TP_STAND,
    { h:[58,30], n:[57,40], m:[57,53], p:[56,66], e1:[59,54], w1:[60,66], e2:[55,54], w2:[54,66], k1:[73,67], f1:[75,89], k2:[45,86], f2:[30,88] },
    TP_STAND,
    { h:[58,30], n:[57,40], m:[57,53], p:[56,66], e1:[59,54], w1:[60,66], e2:[55,54], w2:[54,66], k2:[73,67], f2:[75,89], k1:[45,86], f1:[30,88] },
    TP_STAND ] },
  superman: { name:'Superman', dur:2.6, hint:'Bauchlage, Arme und Beine leicht abheben, Blick zum Boden.', poses:[
    { h:[90,83], n:[80,87], m:[64,88], p:[48,88], e1:[94,88], w1:[108,88], e2:[93,89], w2:[107,89], k1:[32,88], f1:[16,88], k2:[32,89], f2:[16,89] },
    { h:[90,79], n:[80,84], m:[64,92], p:[48,87], e1:[94,80], w1:[107,74], e2:[93,81], w2:[106,75], k1:[32,84], f1:[17,78], k2:[32,85], f2:[17,79] } ] },
  wallsit: { name:'Wandsitzen', dur:3.5, hint:'Rücken an der Wand, Knie über den Fersen. Oberschenkel höchstens waagerecht.', extra:'<line class="tp-fig-wall" x1="36" y1="10" x2="36" y2="90"/>', poses:[
    { h:[42,34], n:[41,43], m:[41,53], p:[41,63], e1:[45,55], w1:[54,61], e2:[44,55], w2:[53,62], k1:[60,63], f1:[61,89], k2:[59,64], f2:[59,89] },
    { h:[42,33], n:[41,42.5], m:[41,53], p:[41,63], e1:[45,54.5], w1:[54,60.5], e2:[44,54.5], w2:[53,61.5], k1:[60,63], f1:[61,89], k2:[59,64], f2:[59,89] } ] },
  catcow: { name:'Katze-Kuh', dur:5, hint:'Mit dem Atem: ausatmen rund, einatmen ins Hohlkreuz.', poses:[
    tpP(TP_QUAD, { h:[85,68], m:[62,50] }),
    tpP(TP_QUAD, { h:[89,53], m:[62,80] }),
    tpP(TP_QUAD, { h:[85,68], m:[62,50] }) ] },
  worldsgreatest: { name:'Weltbeste Dehnung', dur:3.6, sides:true, hint:'Großer Ausfallschritt, Ellbogen zum Fuß, dann Arm zur Decke drehen.', poses:[
    { h:[84,52], n:[76,57], m:[65,64], p:[54,72], e1:[74,70], w1:[73,82], e2:[78,73], w2:[80,89], k1:[72,69], f1:[77,89], k2:[35,82], f2:[15,88] },
    { h:[80,47], n:[75,56], m:[65,64], p:[54,72], e1:[75,42], w1:[75,28], e2:[78,73], w2:[80,89], k1:[72,69], f1:[77,89], k2:[35,82], f2:[15,88] },
    { h:[84,52], n:[76,57], m:[65,64], p:[54,72], e1:[74,70], w1:[73,82], e2:[78,73], w2:[80,89], k1:[72,69], f1:[77,89], k2:[35,82], f2:[15,88] } ] },
  hipflexor: { name:'Hüftbeuger-Dehnung', dur:3.6, sides:true, hint:'Hinteres Knie am Boden. Becken aufrichten, Po anspannen, dann leicht nach vorn.', poses:[
    { h:[52,28], n:[52,38], m:[52,52], p:[52,65], e1:[58,51], w1:[55,63], e2:[47,51], w2:[50,63], k1:[70,66], f1:[71,89], k2:[38,88], f2:[20,89] },
    { h:[55,31], n:[55,41], m:[57,55], p:[59,68], e1:[61,54], w1:[61,66], e2:[50,54], w2:[56,66], k1:[75,67], f1:[71,89], k2:[38,88], f2:[20,89] } ] },
  thoracic: { name:'Brustwirbel-Rotation', dur:3.2, sides:true, hint:'Im Vierfüßlerstand Hand an den Hinterkopf, Ellbogen nach oben aufdrehen.', poses:[
    tpP(TP_QUAD, { h:[87,59], e1:[80,75], w1:[86,63] }),
    tpP(TP_QUAD, { h:[85,54], e1:[79,47], w1:[87,55] }),
    tpP(TP_QUAD, { h:[87,59], e1:[80,75], w1:[86,63] }) ] },
  child: { name:'Kindhaltung', dur:5, hint:'Po zu den Fersen, Arme lang nach vorn, ruhig atmen.', poses:[
    { h:[82,85], n:[74,82], m:[60,72], p:[46,80], e1:[88,88], w1:[103,88], e2:[87,89], w2:[102,89], k1:[62,88], f1:[40,89], k2:[61,89], f2:[39,89] },
    { h:[82,85], n:[74,82], m:[60,66], p:[46,79], e1:[88,88], w1:[103,88], e2:[87,89], w2:[102,89], k1:[62,88], f1:[40,89], k2:[61,89], f2:[39,89] } ] },
  armcircles: { name:'Armkreisen', dur:2.4, linear:true, hint:'Große, langsame Kreise, die Richtung zwischendurch wechseln.', poses:
    Array.from({ length:9 }, (_, i) => {
      const a = i / 8 * 2 * Math.PI, v = [Math.sin(a), Math.cos(a)], n = TP_STAND.n;
      const pt = (len, dx = 0) => [n[0] + v[0] * len + dx, n[1] + v[1] * len];
      return tpP(TP_STAND, { e1:pt(12), w1:pt(24), e2:pt(12, -2), w2:pt(24, -2) });
    }) },
};

// Figur zu einem Übungsnamen erraten (Reihenfolge wichtig: Seitstütz vor Stütz)
const TP_FIG_WORDS = [
  [/seitst[üu]tz|side ?plank/i, 'sideplank'], [/liegest[üu]tz|push ?up/i, 'pushup'], [/st[üu]tz|plank/i, 'plank'],
  [/kniebeug|squat/i, 'squat'], [/ausfallschritt|lunge/i, 'lunge'], [/br[üu]cke|bridge/i, 'bridge'],
  [/dead ?bug|k[äa]fer/i, 'deadbug'], [/vierf[üu][ßs]|bird ?dog/i, 'birddog'], [/hollow|schiffchen/i, 'hollow'],
  [/bergsteiger|climber/i, 'climber'], [/katze|kuh|cat/i, 'catcow'], [/weltbeste|world/i, 'worldsgreatest'],
  [/h[üu]ftbeuger|hip ?flex/i, 'hipflexor'], [/brustwirbel|rotation|thorac/i, 'thoracic'], [/kindhaltung|child/i, 'child'],
  [/armkreis|arm ?circle/i, 'armcircles'], [/superman/i, 'superman'], [/wandsitz|wall ?sit/i, 'wallsit'],
];
const tpGuessFigure = name => (TP_FIG_WORDS.find(([re]) => re.test(name || '')) || [])[1] || null;
// Welche Figur zeigt diese Übung? figure: '' = automatisch, 'none' = nur Emoji
const tpExFigure = e => e.figure === 'none' ? null : (TP_FIGS[e.figure] ? e.figure : tpGuessFigure(e.name));

/* Figur als SVG. flip: gespiegelt (für die rechte Seite) */
function tpFigure(key, flip = false, cls = ''){
  const F = TP_FIGS[key]; if (!F) return '';
  const q = a => `${+a[0].toFixed(1)} ${+a[1].toFixed(1)}`;
  const ps = F.poses, n = ps.length;
  const timing = F.linear ? '' : `calcMode="spline" keyTimes="${ps.map((_, i) => +(i / (n - 1)).toFixed(3)).join(';')}" keySplines="${Array(n - 1).fill('.45 0 .55 1').join(';')}"`;
  const anim = (attr, fn) => n < 2 ? '' : `<animate attributeName="${attr}" values="${ps.map(fn).join(';')}" dur="${F.dur}s" repeatCount="indefinite" ${timing}/>`;
  const near = P => `M${q(P.n)}Q${q(P.m)} ${q(P.p)}M${q(P.w1)}L${q(P.e1)} ${q(P.n)}M${q(P.f1)}L${q(P.k1)} ${q(P.p)}`;
  const far  = P => `M${q(P.w2)}L${q(P.e2)} ${q(P.n)}M${q(P.f2)}L${q(P.k2)} ${q(P.p)}`;
  return `<svg class="tp-fig ${cls}" viewBox="0 0 120 100" aria-hidden="true"><g${flip ? ' transform="translate(120 0) scale(-1 1)"' : ''}>
    <line class="tp-fig-ground" x1="4" y1="91.5" x2="116" y2="91.5"/>${F.extra || ''}
    <path class="tp-fig-far" d="${far(ps[0])}">${anim('d', far)}</path>
    <path class="tp-fig-near" d="${near(ps[0])}">${anim('d', near)}</path>
    <circle class="tp-fig-head" r="6.5" cx="${ps[0].h[0]}" cy="${ps[0].h[1]}">${anim('cx', P => P.h[0])}${anim('cy', P => P.h[1])}</circle>
  </g></svg>`;
}
// Figur oder (falls keine passt) das Emoji der Übung
function tpExVisual(e, fallback = '💪', flip = false, cls = ''){
  const k = tpExFigure(e);
  return k ? tpFigure(k, flip, cls) : `<span class="tp-emoji ${cls}">${tpEsc(e.icon || fallback)}</span>`;
}
