// Présentation de soutenance — format « pitch » en 3 parties, une par intervenant
// Lancement : node build_soutenance.js   (après python generer_resultats.py)
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require("./apply_theme.js");

// >>> Remplacer par les noms des trois intervenants <<<
const INTERVENANTS = ["Intervenant 1", "Intervenant 2", "Intervenant 3"];
const DATE = "Planification et optimisation des réseaux · RT5 · décembre 2026";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "sorties");
const CAP = path.join(OUT, "captures");
const R = JSON.parse(fs.readFileSync(path.join(OUT, "resultats.json"), "utf8"));
const P = R.params, M = R.motifs, ENV = R.environnements;
const m9 = M["9"], m7 = M["7"], m3 = M["3"];

// ---------- helpers numériques ----------
const fr = (x, d = 2) => Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const fr0 = (x) => Math.round(x).toLocaleString("fr-FR").replace(/ /g, " ");
const K_HEX = 1.5 * Math.sqrt(3);
const n = P.Pathloss_exp;
const sirN = (N, interf) => 10 * n * Math.log10(Math.sqrt(3 * N)) - 10 * Math.log10(interf);
const TS = 8;
const rCap = (c) => Math.sqrt(c / (P.Dst_ab * P.T_act * K_HEX));
const sites = (r) => Math.ceil(P.Surface_zone_km2 / (K_HEX * r * r));
const pngRatio = (f) => { const b = fs.readFileSync(f); return b.readUInt32BE(20) / b.readUInt32BE(16); };
const sir7s = sirN(7, 2);
const rDense = rCap(m9.canaux_min * TS);

// ---------- thème ----------
const THEME = {
  name: "Planification GSM",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1A1F24", lt1: "FFFFFF", dk2: "0F3B47", lt2: "EEF3F4",
    accent1: "E8692C", accent2: "0F7C8C", accent3: "2E8B57", accent4: "C93C3C",
    accent5: "F2A600", accent6: "6B7A85", hlink: "0F7C8C", folHlink: "6B7A85",
  },
};
const HEX = THEME.colors;
const MONO = "Courier New";

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Soutenance — Outil de planification radio GSM 900";
pres.subject = "Mini-projet 2 — Planification et optimisation des réseaux (RT5)";
const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: "TITRE",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.9, w: 5.9, h: 1.9, fontSize: 30, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 2.95, w: 5.6, h: 0.8, fontSize: 14, color: C.background2, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "PARTIE",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 3.6, y: 1.65, w: 5.9, h: 1.1, fontSize: 28, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENU",
  background: { color: C.background1 },
  margin: [0.5, 0.5, 0.6, 0.5],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.32, w: 9.0, h: 0.72, fontSize: 25, bold: true, color: C.text2, valign: "middle", margin: 0 }, text: "" } },
    { text: { text: "Soutenance · Planification radio GSM 900 · RT5", options: { x: 0.5, y: 5.22, w: 4, h: 0.25, fontSize: 9, color: C.accent6, margin: 0 } } },
  ],
  slideNumber: { x: 9.0, y: 5.22, w: 0.5, h: 0.25, fontSize: 9, color: C.accent6, align: "right" },
});
pres.defineSlideMaster({
  title: "FIN",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.35, w: 9.0, h: 0.75, fontSize: 26, bold: true, color: C.background1, valign: "middle", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 9.0, y: 5.22, w: 0.5, h: 0.25, fontSize: 9, color: C.background2, align: "right" },
});

// ---------- primitives ----------
let objId = 0;
const nm = (s) => `${s}-${++objId}`;
function hexa(slide, x, y, size, fill, text, opts = {}) {
  slide.addText(text || "", {
    shape: pres.shapes.HEXAGON, x, y, w: size, h: size * 0.88, fill: { color: fill },
    line: { color: fill, width: 0 }, fontSize: opts.fontSize || 14, bold: true, fontFace: opts.fontFace,
    color: opts.color || C.background1, align: "center", valign: "middle", margin: 0, objectName: nm("hex"),
  });
}
function card(slide, x, y, w, h, fill, line) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: 0.08, fill: { color: fill || HEX.lt2 }, line: { color: line || fill || HEX.lt2, width: line ? 1.25 : 0 }, objectName: nm("carte"),
  });
}
function txt(slide, text, o) {
  slide.addText(text, Object.assign({ isTextBox: true, margin: 0, fontSize: 14, color: C.text1, valign: "top", objectName: nm("texte") }, o));
}
function line(slide, x1, y1, x2, y2, o = {}) {
  slide.addShape(pres.shapes.LINE, {
    x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.001, h: Math.abs(y2 - y1) || 0.001,
    flipH: x2 < x1, flipV: y2 < y1,
    line: Object.assign({ color: HEX.accent6, width: 1.25, endArrowType: "triangle" }, o), objectName: nm("trait"),
  });
}
const arrow = (s, x1, y1, x2, y2) => line(s, x1, y1, x2, y2);
function moduleBox(slide, x, y, w, h, name, lines, main) {
  card(slide, x, y, w, h, main ? HEX.dk2 : HEX.lt2);
  txt(slide, name, { x: x + 0.15, y: y + 0.12, w: w - 0.3, h: 0.3, fontSize: 13, bold: true, fontFace: MONO, color: main ? C.background1 : C.text2 });
  txt(slide, lines.join("\n"), { x: x + 0.15, y: y + 0.45, w: w - 0.3, h: h - 0.5, fontSize: 11, color: main ? C.background2 : C.accent6 });
}
const hdr = (t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk2 } } });
const tableOpts = (o) => Object.assign({ color: HEX.dk1, valign: "middle", border: { type: "solid", pt: 0.5, color: "D5DDE0" }, fill: { color: "FFFFFF" } }, o);
const chartText = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt", titleFontFace: "+mn-lt", valAxisTitleFontFace: "+mn-lt", catAxisTitleFontFace: "+mn-lt" };
const axisStyle = () => ({
  catAxisLabelColor: "6B7A85", valAxisLabelColor: "6B7A85", catAxisLabelFontSize: 11, valAxisLabelFontSize: 10,
  valGridLine: { color: "E3E8EA", size: 0.75 }, catGridLine: { style: "none" }, catAxisLineShow: true, valAxisLineShow: false,
  dataLabelFontSize: 10, dataLabelColor: "1A1F24",
});

// ---------- les trois parties ----------
const PARTS = [
  { num: 1, who: INTERVENANTS[0], titre: "Le besoin et notre méthode", court: "Besoin et méthode", color: HEX.accent1, duree: "≈ 5 min",
    prog: ["Le problème posé et ce qu'il coûte de mal le résoudre", "Ce que notre outil apporte", "La méthode suivie : un cycle en V", "Données, hypothèses et traçabilité des exigences"] },
  { num: 2, who: INTERVENANTS[1], titre: "Le moteur : modèles et algorithmes", court: "Modèles et algorithmes", color: HEX.accent2, duree: "≈ 6 min",
    prog: ["La chaîne de calcul de bout en bout", "Bilan de liaison, réutilisation et SIR", "Notre algorithme d'affectation des groupes", "Allocation des canaux, architecture et tests"] },
  { num: 3, who: INTERVENANTS[2], titre: "Résultats, décision et valeur", court: "Résultats et valeur", color: HEX.accent3, duree: "≈ 6 min + démo",
    prog: ["Résultats pour N = 3, 7, 9 et plan 7×7", "Capacité et environnement", "Notre recommandation d'ingénieur", "Démonstration, valeur ajoutée et suite"] },
];
const section = (p) => `Partie ${p.num} — ${p.titre}`;

function divider(p) {
  pres.addSection({ title: section(p) });
  const s = pres.addSlide({ masterName: "PARTIE", sectionTitle: section(p) });
  s.addText(p.titre, { placeholder: "title" });
  hexa(s, 0.7, 1.55, 2.3, p.color, String(p.num), { fontSize: 72, fontFace: "Cambria" });
  txt(s, `PARTIE ${p.num} / 3`, { x: 3.6, y: 1.35, w: 4, h: 0.3, fontSize: 12, bold: true, color: p.color, charSpacing: 2 });
  txt(s, [
    { text: p.who, options: { bold: true, color: "FFFFFF" } },
    { text: `   ·   ${p.duree}`, options: { color: HEX.lt2 } },
  ], { x: 3.6, y: 2.88, w: 5.9, h: 0.35, fontSize: 15 });
  txt(s, p.prog.map((t, k) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: k < p.prog.length - 1 } })),
    { x: 3.6, y: 3.3, w: 5.9, h: 1.4, fontSize: 13, color: HEX.lt2, paraSpaceAfter: 4 });
  // barre de progression
  PARTS.forEach((q, k) => {
    const x = 0.7 + k * 3.0;
    s.addShape(pres.shapes.RECTANGLE, { x, y: 4.95, w: 2.8, h: 0.07, fill: { color: q.num === p.num ? q.color : "2B5866" }, line: { width: 0, color: "2B5866" }, objectName: nm("progres") });
    txt(s, `${q.num}. ${q.court}`, { x, y: 5.07, w: 2.8, h: 0.25, fontSize: 9.5, color: q.num === p.num ? "FFFFFF" : "6B8C96", bold: q.num === p.num });
  });
  return s;
}
function content(p, title) {
  const s = pres.addSlide({ masterName: "CONTENU", sectionTitle: section(p) });
  s.addText(title, { placeholder: "title" });
  s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 10, h: 0.07, fill: { color: p.color }, line: { width: 0, color: p.color }, objectName: nm("bande") });
  txt(s, `PARTIE ${p.num} · ${p.who.toUpperCase()}`, { x: 5.0, y: 0.13, w: 4.5, h: 0.2, fontSize: 8.5, bold: true, color: p.color, align: "right", charSpacing: 1 });
  return s;
}
function relais(s, next) {
  s.addText(`Relais → ${next.who}`, {
    shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.06, x: 6.5, y: 5.17, w: 2.3, h: 0.3,
    fill: { color: next.color }, line: { color: next.color, width: 0 }, fontSize: 10, bold: true, color: "FFFFFF",
    align: "center", valign: "middle", margin: 0, objectName: nm("relais"),
  });
}
const [P1, P2, P3] = PARTS;

// =====================================================================
// 1. Titre
pres.addSection({ title: "Ouverture" });
let s = pres.addSlide({ masterName: "TITRE", sectionTitle: "Ouverture" });
s.addText("Planifier un réseau GSM 900, de la formule au plan de fréquences", { placeholder: "title" });
s.addText("Un outil Python qui dimensionne, cartographie et alloue les fréquences en moins d'une milliseconde", { placeholder: "body" });
PARTS.forEach((p, k) => {
  const x = 0.6 + k * 1.95;
  hexa(s, x, 3.95, 0.42, p.color, String(p.num), { fontSize: 12 });
  txt(s, p.who, { x: x + 0.5, y: 3.98, w: 1.4, h: 0.32, fontSize: 12, bold: true, color: C.background1, valign: "middle" });
});
txt(s, DATE, { x: 0.6, y: 4.75, w: 6, h: 0.3, fontSize: 11, color: C.background2 });
{
  const sz = 1.05, cx = 7.75, cy = 2.5, dx = sz * 0.75, dy = sz * 0.88;
  const pos = [[0, 0], [0, -1], [0, 1], [-1, -0.5], [-1, 0.5], [1, -0.5], [1, 0.5]];
  const cols = [HEX.accent1, HEX.accent2, HEX.accent5, HEX.accent3, "3A6F7D", "2B5866", HEX.accent2];
  pos.forEach(([a, b], k) => hexa(s, cx + a * dx - sz / 2, cy + b * dy - (sz * 0.88) / 2, sz, cols[k], `G${k + 1}`, { fontSize: 15 }));
}
s.addNotes(`${P1.who} : « Bonjour. Imaginez qu'on vous confie 124 fréquences et une zone de 1 000 km² à couvrir en GSM. Combien d'antennes, où, avec quelles fréquences ? C'est ce problème que notre outil résout en un clic. » Présenter les trois intervenants et leur partie.`);

// 2. Déroulé par intervenant
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Ouverture" });
s.addText("Trois parties, trois intervenants", { placeholder: "title" });
PARTS.forEach((p, k) => {
  const x = 0.5 + k * 3.05;
  card(s, x, 1.2, 2.85, 3.35);
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.2, w: 2.85, h: 0.08, fill: { color: p.color }, line: { width: 0, color: p.color }, objectName: nm("bande") });
  hexa(s, x + 0.2, 1.45, 0.6, p.color, String(p.num), { fontSize: 18 });
  txt(s, p.titre, { x: x + 0.95, y: 1.42, w: 1.75, h: 0.58, fontSize: 13.5, bold: true, valign: "middle" });
  txt(s, [{ text: p.who, options: { bold: true, color: p.color } }, { text: `  ·  ${p.duree}`, options: { color: HEX.accent6 } }],
    { x: x + 0.2, y: 2.15, w: 2.5, h: 0.3, fontSize: 11.5 });
  txt(s, p.prog.map((t, j) => ({ text: t, options: { bullet: { indent: 12 }, breakLine: j < p.prog.length - 1 } })),
    { x: x + 0.2, y: 2.55, w: 2.5, h: 1.9, fontSize: 11.5, color: C.text1, paraSpaceAfter: 5 });
});
txt(s, "Puis démonstration en direct de l'interface et questions (≈ 3 min)", { x: 0.5, y: 4.7, w: 9.0, h: 0.35, fontSize: 13, italic: true, color: C.text2, align: "center" });
s.addNotes(`${P1.who} : annoncer le plan. Le fil rouge : un besoin, une méthode, un moteur, des résultats et une recommandation. Durée totale visée : 17 à 20 minutes.`);

// =====================================================================
// PARTIE 1 — Le besoin et notre méthode
s = divider(P1);
s.addNotes(`${P1.who} : « Je commence par le problème que l'on devait résoudre et la méthode que nous avons suivie pour le résoudre de façon fiable. »`);

// 3. Le problème
s = content(P1, "Planifier, c'est répondre à trois questions");
const questions = [
  ["Couverture", "Jusqu'où porte une cellule ?", "→ rayon R", HEX.accent2],
  ["Interférence", "À quelle distance réutiliser une même fréquence ?", "→ distance D, SIR", HEX.accent1],
  ["Capacité", "Combien d'abonnés chaque cellule peut-elle servir ?", "→ canaux par cellule", HEX.accent3],
];
questions.forEach(([t, q, out, col], k) => {
  const x = 0.5 + k * 3.05;
  card(s, x, 1.2, 2.85, 2.0);
  hexa(s, x + 0.2, 1.38, 0.55, col, String(k + 1), { fontSize: 15 });
  txt(s, t, { x: x + 0.9, y: 1.4, w: 1.8, h: 0.45, fontSize: 16, bold: true, valign: "middle" });
  txt(s, q, { x: x + 0.2, y: 2.05, w: 2.5, h: 0.6, fontSize: 12.5, color: C.text1 });
  txt(s, out, { x: x + 0.2, y: 2.7, w: 2.5, h: 0.35, fontSize: 12.5, bold: true, color: col });
});
card(s, 0.5, 3.4, 9.0, 1.55, "FBEAEA");
txt(s, "L'enjeu", { x: 0.7, y: 3.52, w: 2.0, h: 0.35, fontSize: 15, bold: true, color: C.accent4 });
txt(s, [
  { text: "Les trois questions sont liées : ", options: { bold: true } },
  { text: `plus de réutilisation donne plus de canaux, mais plus d'interférence. Avec N = 7, le SIR tombe à ${fr(m7.SIR_dB, 1)} dB < ${P.SIR_min_dB} dB : tout le réseau est dégradé.`, options: { breakLine: true } },
  { text: "À la main : ", options: { bold: true } },
  { text: "une dizaine de formules enchaînées, à refaire pour chaque motif, chaque milieu, chaque densité — et aucune carte." },
], { x: 0.7, y: 3.9, w: 8.6, h: 1.0, fontSize: 12.5, paraSpaceAfter: 4 });
s.addNotes(`${P1.who} : poser le problème. Un opérateur dispose de ${P.Nf} canaux seulement. Il doit couvrir, limiter l'interférence et servir les abonnés : trois objectifs contradictoires. Une erreur de motif se paie sur tout le réseau.`);

// 4. Notre réponse
s = content(P1, "Notre réponse : un outil qui chiffre en un clic");
const stats = [
  ["< 1 ms", "pour un dimensionnement complet : bilan, carte et allocation", HEX.accent2],
  [`${P.Nf}/${P.Nf}`, "canaux alloués, aucun perdu ni dupliqué", HEX.accent1],
  ["49", "cellules avec groupe, liste de canaux et position GPS", HEX.accent5],
  ["17/17", "tests automatisés réussis", HEX.accent3],
];
stats.forEach(([v, d, col], k) => {
  const x = 0.5 + k * 2.3;
  card(s, x, 1.25, 2.1, 2.05);
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.25, w: 0.07, h: 2.05, fill: { color: col }, line: { width: 0, color: col }, objectName: nm("liseré") });
  txt(s, v, { x: x + 0.25, y: 1.45, w: 1.75, h: 0.7, fontSize: 28, bold: true, fontFace: "Cambria", color: col });
  txt(s, d, { x: x + 0.25, y: 2.25, w: 1.7, h: 0.95, fontSize: 12, color: C.text1 });
});
const verbes = [["Calculer", "R, D, SIR, capacité"], ["Visualiser", "plan hexagonal légendé"], ["Décider", "comparer motifs et milieux"], ["Exporter", "PNG, CSV, JSON"]];
verbes.forEach(([v, d], k) => {
  const x = 0.5 + k * 2.3;
  s.addText([{ text: v, options: { bold: true, fontSize: 14, breakLine: true } }, { text: d, options: { fontSize: 10.5, color: HEX.lt2 } }], {
    shape: pres.shapes.CHEVRON, x, y: 3.6, w: 2.2, h: 0.95, fill: { color: HEX.dk2 }, line: { color: HEX.dk2, width: 0 },
    color: "FFFFFF", align: "center", valign: "middle", margin: [0, 18, 0, 18], objectName: nm("chevron"),
  });
});
txt(s, "Changer un paramètre et voir immédiatement son effet sur tout le réseau.", { x: 0.5, y: 4.7, w: 9.0, h: 0.35, fontSize: 13, italic: true, color: C.text2, align: "center" });
s.addNotes(`${P1.who} : la proposition de valeur. Chiffres mesurés : planifier() prend environ 0,5 ms ; comparer 5 motifs et 3 milieux prend environ 3 ms. L'ingénieur peut donc explorer des dizaines de scénarios au lieu d'en calculer un seul à la main.`);

// 5. Méthodologie — cycle en V
s = content(P1, "Méthodologie : un cycle en V, chaque étape vérifiée");
line(s, 0.9, 1.5, 5.0, 4.1, { color: HEX.lt2, width: 26, endArrowType: undefined });
line(s, 5.0, 4.1, 9.1, 1.5, { color: HEX.lt2, width: 26, endArrowType: undefined });
const BW = 2.75, BH = 0.78;
const vLeft = [
  ["1. Analyser le besoin", "matrice des exigences du sujet", 0.5, 1.15],
  ["2. Modéliser", "Friis, log-distance, SIR, capacité", 1.1, 2.03],
  ["3. Concevoir", "architecture, algorithme (i, j)", 1.7, 2.91],
];
const vRight = [
  ["7. Valider", "exigences cochées + démonstration", 9.5 - BW, 1.15],
  ["6. Vérifier le modèle", "valeurs de référence, D mesurée = D", 8.9 - BW, 2.03],
  ["5. Tester", "17 tests unitaires automatisés", 8.3 - BW, 2.91],
];
[0, 1, 2].forEach((k) => {
  const [, , xl, y] = vLeft[k], [, , xr] = vRight[k];
  line(s, xl + BW, y + BH / 2, xr, y + BH / 2, { color: P1.color, width: 1.25, dashType: "dash", endArrowType: "triangle", beginArrowType: "triangle" });
});
const vBox = ([t, d, x, y], fill, dark) => {
  card(s, x, y, BW, BH, fill || "FFFFFF", fill ? undefined : "C9D4D8");
  txt(s, t, { x: x + 0.15, y: y + 0.08, w: BW - 0.3, h: 0.3, fontSize: 13, bold: true, color: dark ? C.background1 : C.text2 });
  txt(s, d, { x: x + 0.15, y: y + 0.4, w: BW - 0.3, h: 0.32, fontSize: 10.5, color: dark ? C.background2 : C.accent6 });
};
vLeft.forEach((b) => vBox(b));
vRight.forEach((b) => vBox(b));
vBox(["4. Implémenter", "Python : back_end, interface, exports", 5.0 - BW / 2, 3.79], HEX.dk2, true);
txt(s, "conception", { x: 0.5, y: 4.15, w: 1.5, h: 0.3, fontSize: 11, italic: true, color: C.accent6 });
txt(s, "vérification", { x: 8.0, y: 4.15, w: 1.5, h: 0.3, fontSize: 11, italic: true, color: C.accent6, align: "right" });
txt(s, "Chaque étape de conception a son étape de preuve : rien n'est livré sans vérification.", { x: 0.5, y: 4.72, w: 9.0, h: 0.35, fontSize: 12.5, bold: true, color: P1.color, align: "center" });
s.addNotes(`${P1.who} : la méthode. À gauche on descend du besoin vers le code ; à droite on remonte en vérifiant chaque niveau. Les flèches en pointillé relient chaque étape à sa vérification : les formules sont testées (5), le modèle est confronté aux valeurs de référence du cours et à la mesure géométrique sur la carte (6), et chaque exigence du sujet est cochée (7).`);

// 6. Données d'entrée et hypothèses
s = content(P1, "Données d'entrée et hypothèses");
const rowsP = [[hdr("Paramètre"), hdr("Valeur")],
  ["Puissance BTS / mobile", `${P.P_BTS_dBm} / ${P.P_MS_dBm} dBm`],
  ["Sensibilité récepteur", `${P.P_sens_dBm} dBm`],
  ["Gain d'antennes", `${P.G_ant_dB} dB`],
  ["Fréquence porteuse", `${P.f_port_MHz} MHz`],
  ["Exposant n (urbain)", fr(n, 1)],
  ["Canaux disponibles Nf", `${P.Nf}`],
  ["SIR minimal", `${P.SIR_min_dB} dB`],
  ["Densité / taux d'activité", `${P.Dst_ab} ab./km² · ${fr0(P.T_act * 100)} %`],
];
s.addTable(rowsP, tableOpts({ x: 0.5, y: 1.2, w: 4.5, colW: [2.6, 1.9], fontSize: 12, rowH: 0.38, objectName: nm("tableau-params") }));
card(s, 5.3, 1.2, 4.2, 3.45);
txt(s, "Hypothèses du modèle", { x: 5.5, y: 1.35, w: 3.8, h: 0.35, fontSize: 15, bold: true });
const hyps = [
  "Cellules hexagonales régulières, même R partout",
  "Liaison montante limitante (mobile à 23 dBm)",
  "Propagation log-distance, PL(d0) en espace libre",
  "Interférence : 6 cellules co-canal du 1er anneau",
  "Capacité : un actif simultané par canal",
];
txt(s, hyps.map((t, k) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: k < hyps.length - 1 } })),
  { x: 5.5, y: 1.8, w: 3.85, h: 2.1, fontSize: 12.5, color: C.text1, paraSpaceAfter: 6 });
txt(s, "Tout est modifiable dans params.json ou dans l'interface.", { x: 5.5, y: 4.0, w: 3.85, h: 0.5, fontSize: 12, italic: true, color: C.accent2 });
s.addNotes(`${P1.who} : les données du sujet et nos hypothèses. On les rend explicites pour que chaque résultat soit reproductible et discutable. Ce sont aussi les limites qu'on reprendra en fin de présentation.`);

// 7. Traçabilité des exigences
s = content(P1, "Traçabilité : chaque exigence a sa preuve");
const ok = { text: "✓", options: { bold: true, color: HEX.accent3, align: "center" } };
const rowsCdc = [
  [hdr("Exigence du sujet"), hdr("Réalisation"), hdr("Preuve"), { text: "", options: { fill: { color: HEX.dk2 } } }],
  ["Lire, modifier, sauvegarder params.json", "charger / sauvegarder_params", "interface", ok],
  ["Calculer R, D, SIR, abonnés, canaux", "calculer() → Resultats", "tests bilan, SIR", ok],
  ["Plan hexagonal coloré par groupe", "AffecteurMotif, generer_grille", "test D mesurée", ok],
  ["Allouer les Nf canaux aux N groupes", "allouer_canaux (2 stratégies)", "test 0 canal perdu", ok],
  ["Exporter un PNG légendé (≥ 7×7)", "tracer_plan + export", "plan_cellulaire_N9", ok],
  ["Tableau comparatif N = 3, 7, 9", "tableau_comparatif.csv", "test CSV", ok],
  ["Options : motifs, milieux, carte", "comparaisons + GPS fictif", "tests GPS", ok],
];
s.addTable(rowsCdc, tableOpts({ x: 0.5, y: 1.2, w: 9.0, colW: [3.3, 2.9, 2.2, 0.6], fontSize: 12, rowH: 0.42, objectName: nm("tableau-cdc") }));
relais(s, P2);
s.addNotes(`${P1.who} : la matrice de traçabilité, étapes 1 et 7 du cycle en V. Toutes les exigences et les options sont couvertes, chacune avec une preuve. « Je laisse ${P2.who} vous montrer comment le moteur de calcul fonctionne. »`);

// =====================================================================
// PARTIE 2 — Le moteur
s = divider(P2);
s.addNotes(`${P2.who} : « Je vais vous montrer ce qu'il y a sous le capot : la chaîne de calcul, les modèles, et l'algorithme qui est le cœur technique du projet. »`);

// 8. Chaîne de calcul
s = content(P2, "La chaîne de calcul en un coup d'œil");
const BW2 = 1.95, GAP = 0.4;
const chain1 = [
  ["Entrées", "params.json", "charger_params()"],
  ["Bilan de liaison", `MAPL ${fr(m9.MAPL_dB, 0)} dB`, "mapl()"],
  ["Couverture", `R = ${fr(m9.R_km)} km`, "rayon_cellule()"],
  ["Réutilisation", `D = ${fr(m9.D_km)} km`, "distance_reutilisation()"],
];
const chain2 = [
  ["Interférence", `SIR ${fr(m9.SIR_dB)} dB`, "sir_db()"],
  ["Allocation", `${m9.canaux_min}–${m9.canaux_max} canaux`, "allouer_canaux()"],
  ["Carte", "49 cellules", "generer_grille()"],
  ["Livrables", "PNG · CSV · JSON", "exporter_*()"],
];
const chainBox = ([l, v, f], x, y, hl) => {
  card(s, x, y, BW2, 1.3, hl ? HEX.dk2 : HEX.lt2);
  txt(s, l, { x: x + 0.15, y: y + 0.12, w: BW2 - 0.3, h: 0.25, fontSize: 10.5, color: hl ? C.background2 : C.accent6 });
  txt(s, v, { x: x + 0.15, y: y + 0.4, w: BW2 - 0.3, h: 0.42, fontSize: 16, bold: true, fontFace: "Cambria", color: hl ? C.background1 : C.text2, fit: "shrink" });
  txt(s, f, { x: x + 0.15, y: y + 0.9, w: BW2 - 0.3, h: 0.3, fontSize: 8, fontFace: MONO, color: hl ? "9FD3DA" : C.accent2, fit: "shrink" });
};
chain1.forEach((b, k) => {
  const x = 0.5 + k * (BW2 + GAP);
  chainBox(b, x, 1.2, false);
  if (k < 3) arrow(s, x + BW2 + 0.05, 1.85, x + BW2 + GAP - 0.05, 1.85);
});
arrow(s, 0.5 + 3 * (BW2 + GAP) + BW2 / 2, 2.52, 0.5 + 3 * (BW2 + GAP) + BW2 / 2, 2.88);
chain2.forEach((b, k) => {
  const x = 0.5 + (3 - k) * (BW2 + GAP);
  chainBox(b, x, 2.9, k === 0);
  if (k < 3) arrow(s, x - 0.05, 3.55, x - GAP + 0.05, 3.55);
});
txt(s, [
  { text: "Un seul appel : ", options: { bold: true } },
  { text: "planifier(params)", options: { fontFace: MONO, color: HEX.accent2 } },
  { text: " → résultats, allocation et grille, en ≈ 0,5 ms. L'interface, les exports et cette présentation lisent les mêmes résultats." },
], { x: 0.5, y: 4.4, w: 9.0, h: 0.6, fontSize: 12.5, color: C.text1 });
s.addNotes(`${P2.who} : la chaîne complète, avec les valeurs obtenues pour N = 9. Chaque boîte est une fonction testée séparément. Le SIR est mis en évidence parce que c'est le critère qui fixe le motif.`);

// 9. Bilan de liaison
s = content(P2, "Bilan de liaison : la liaison montante fixe R");
const steps = [
  [`P_TX = min(${P.P_BTS_dBm} ; ${P.P_MS_dBm}) = ${P.P_MS_dBm} dBm`, "puissance_tx()"],
  [`MAPL = P_TX − P_sens + G_ant = ${fr(m9.MAPL_dB, 0)} dB`, "mapl()"],
  [`PL(d0) = 20·log10(4π·d0/λ) = ${fr(m9.PL_d0_dB)} dB`, "fspl_db()"],
  [`R = d0 · 10^((MAPL − PL(d0)) / 10n) = ${fr(m9.R_km)} km`, "rayon_cellule()"],
];
steps.forEach(([f, fn], k) => {
  const y = 1.2 + k * 0.9;
  hexa(s, 0.5, y + 0.02, 0.6, HEX.dk2, String(k + 1), { fontSize: 15 });
  txt(s, f, { x: 1.3, y, w: 5.3, h: 0.38, fontSize: 15, fontFace: "Cambria", color: C.text2 });
  txt(s, fn, { x: 1.3, y: y + 0.4, w: 5.2, h: 0.3, fontSize: 12, fontFace: MONO, color: C.accent2 });
});
card(s, 6.8, 1.2, 2.7, 3.55);
txt(s, "Nos choix", { x: 7.0, y: 1.38, w: 2.3, h: 0.35, fontSize: 15, bold: true });
txt(s, [
  { text: "Liaison montante : ", options: { bold: true } }, { text: "le mobile (23 dBm) limite, pas la BTS.", options: { breakLine: true } },
  { text: " ", options: { breakLine: true } },
  { text: "PL(d0) : ", options: { bold: true } }, { text: "Friis par défaut, fixable (91,5 dB → R ≈ 9,06 km).", options: { breakLine: true } },
  { text: " ", options: { breakLine: true } },
  { text: "Garde-fou : ", options: { bold: true } }, { text: "avertissement si MAPL ≤ PL(d0)." },
], { x: 7.0, y: 1.8, w: 2.3, h: 2.8, fontSize: 12, color: C.accent6 });
s.addNotes(`${P2.who} : la BTS émet à 43 dBm mais le mobile à 23 dBm : le sens montant est limitant. Le sujet laisse le choix de PL(d0) ; on le calcule en espace libre et on le rend paramétrable. L'écart 9,04 / 9,06 km vient uniquement de l'arrondi.`);

// 10. Réutilisation et SIR
s = content(P2, "Réutilisation et SIR : seuls N et n comptent");
const forms = [
  ["Motif valide", "N = i² + i·j + j²", "trouver_ij(N)"],
  ["Distance de réutilisation", "D / R = √(3N)  ⇒  D = R·√(3N)", "distance_reutilisation()"],
  ["SIR, 6 interféreurs", "S/I (dB) = 10·n·log10(D/R) − 10·log10 6", "sir_db()"],
  ["Motif minimal", "plus petit N valide tel que SIR ≥ SIR_min", "N_minimal()"],
];
forms.forEach(([t, f, fn], k) => {
  const y = 1.2 + k * 0.9;
  card(s, 0.5, y, 5.9, 0.78);
  txt(s, t, { x: 0.7, y: y + 0.08, w: 2.1, h: 0.62, fontSize: 13, bold: true, valign: "middle" });
  txt(s, f, { x: 2.8, y: y + 0.08, w: 3.5, h: 0.35, fontSize: 13, fontFace: "Cambria", color: C.text2 });
  txt(s, fn, { x: 2.8, y: y + 0.44, w: 3.5, h: 0.28, fontSize: 11, fontFace: MONO, color: C.accent2 });
});
card(s, 6.8, 1.2, 2.7, 3.5, HEX.dk2);
txt(s, "À retenir", { x: 7.0, y: 1.38, w: 2.3, h: 0.35, fontSize: 15, bold: true, color: C.background1 });
txt(s, "Réduire R ne change pas le SIR : D diminue dans le même rapport.\n\nPour gagner en SIR : augmenter N, ou sectoriser (2 interféreurs au lieu de 6).",
  { x: 7.0, y: 1.85, w: 2.3, h: 2.7, fontSize: 13, color: C.background2 });
s.addNotes(`${P2.who} : point souvent mal compris. Dans ce modèle le SIR dépend seulement de N et de n. Réduire les cellules sert la capacité, pas l'interférence. Cette remarque prépare la recommandation de la partie 3.`);

// 11. Algorithme d'affectation
s = content(P2, "Notre cœur algorithmique : affecter les groupes");
const algo = [
  ["Coordonnées axiales (q, r)", "La grille hexagonale devient un réseau entier en 2D."],
  ["Vecteurs co-canal", "v1 = (i, j) et v2 = (−j, i + j), soit v1 tourné de 60°."],
  ["Représentant de chaque cellule", "m = ((i+j)·q + j·r) / N, n = (−j·q + i·r) / N, puis (q, r) − ⌊m⌋·v1 − ⌊n⌋·v2"],
  ["Numérotation", "Même représentant = même groupe ; le cluster central reçoit G1 à GN."],
];
algo.forEach(([t, d], k) => {
  const y = 1.15 + k * 0.95;
  hexa(s, 0.5, y + 0.03, 0.55, HEX.accent2, String(k + 1), { fontSize: 14 });
  txt(s, t, { x: 1.25, y, w: 4.9, h: 0.3, fontSize: 14, bold: true });
  txt(s, d, { x: 1.25, y: y + 0.32, w: 4.9, h: 0.55, fontSize: 12, color: C.accent6 });
});
card(s, 6.5, 1.15, 3.0, 1.75, "FBEAEA");
txt(s, "Difficulté : (a·q + b·r) mod N", { x: 6.7, y: 1.3, w: 2.6, h: 0.5, fontSize: 13, bold: true, color: C.accent4 });
txt(s, "La formule classique échoue pour N = 9 : elle ne produit que 3 groupes au lieu de 9.", { x: 6.7, y: 1.8, w: 2.6, h: 1.0, fontSize: 12, color: C.text1 });
card(s, 6.5, 3.05, 3.0, 1.75, "E3F1EA");
txt(s, "Notre solution", { x: 6.7, y: 3.2, w: 2.6, h: 0.35, fontSize: 13, bold: true, color: C.accent3 });
txt(s, "Valable pour tout N valide : la maille (v1, v2) contient exactement N cellules, car det = i² + ij + j² = N.", { x: 6.7, y: 3.58, w: 2.6, h: 1.15, fontSize: 12, color: C.text1 });
s.addNotes(`${P2.who} : c'est la vraie difficulté du projet. Deux cellules ont le même groupe si et seulement si leur différence est une combinaison entière de v1 et v2. Pour N = 9, (i, j) = (3, 0), v1 = (3, 0), v2 = (0, 3) : maille 3 × 3. La preuve que ça marche viendra avec les tests géométriques.`);

// 12. Allocation des canaux
s = content(P2, `Allocation des ${P.Nf} canaux aux ${m9.N} groupes`);
const allocCols = [
  ["Contiguë", "G1 : 1 à 14 · G2 : 15 à 28 …", "Simple, mais canaux adjacents dans une même cellule", HEX.accent6, ""],
  ["Entrelacée (retenue)", "G1 : 1, 10, 19 … 118 · G2 : 2, 11, 20 …", "Porteuses d'une cellule espacées de 9 canaux (1,8 MHz)", HEX.accent2, "✓"],
];
allocCols.forEach(([t, ex, d, col, mark], k) => {
  const x = 0.5 + k * 4.6;
  card(s, x, 1.2, 4.4, 1.9);
  hexa(s, x + 0.2, 1.35, 0.5, col, mark, { fontSize: 14 });
  txt(s, t, { x: x + 0.85, y: 1.37, w: 3.4, h: 0.42, fontSize: 15, bold: true, valign: "middle" });
  txt(s, ex, { x: x + 0.25, y: 1.95, w: 3.95, h: 0.35, fontSize: 12, color: C.accent2, fontFace: "Cambria" });
  txt(s, d, { x: x + 0.25, y: 2.4, w: 3.95, h: 0.6, fontSize: 12.5 });
});
const alloc9 = R.allocation["9"];
const tailles = Object.keys(alloc9).map((g) => alloc9[g].length);
s.addChart(pres.charts.BAR, [{ name: "Canaux par groupe", labels: Object.keys(alloc9).map((g) => `G${g}`), values: tailles }],
  Object.assign({ x: 0.4, y: 3.25, w: 5.6, h: 1.85, chartColors: [HEX.accent2], barGapWidthPct: 50, showValue: true, dataLabelPosition: "outEnd",
    showLegend: false, valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 16, showTitle: true, title: "Canaux par groupe (N = 9)", titleFontSize: 11, titleColor: "1A1F24",
    objectName: nm("graphique-groupes") }, Object.assign(axisStyle(), { valGridLine: { style: "none" } }), chartText));
txt(s, [
  { text: `${P.Nf} = ${m9.N} × ${Math.floor(P.Nf / m9.N)} + ${P.Nf % m9.N}`, options: { bold: true, breakLine: true } },
  { text: `Les ${P.Nf % m9.N} canaux restants vont à G1–G${P.Nf % m9.N}. Aucun canal perdu : vérifié par test.` },
], { x: 6.3, y: 3.6, w: 3.2, h: 1.3, fontSize: 13 });
s.addNotes(`${P2.who} : deux stratégies implémentées. L'entrelacée espace les porteuses d'une même cellule, ce qui limite l'interférence entre canaux adjacents. Le surplus va aux premiers groupes comme le demande le sujet, et chaque cellule de la carte reçoit sa liste exacte de canaux.`);

// 13. Architecture
s = content(P2, "Architecture : un cœur de calcul sans interface");
moduleBox(s, 0.5, 1.25, 2.05, 1.0, "params.json", ["paramètres d'entrée", "lus et sauvegardés"]);
moduleBox(s, 0.5, 2.55, 2.05, 1.0, "test_back_end.py", ["17 tests unitaires"]);
moduleBox(s, 2.95, 1.25, 2.75, 2.3, "back_end.py", ["bilan de liaison : MAPL, R", "réutilisation D et SIR", "capacité par cellule", "grille hexagonale (i, j)", "allocation des canaux", "avertissements, exports CSV"], true);
moduleBox(s, 6.1, 1.25, 3.4, 1.0, "front_end.py", ["interface Tkinter : saisie, carte,", "tableaux, exports PNG / CSV"]);
moduleBox(s, 6.1, 2.55, 3.4, 1.0, "generer_resultats.py", ["génération sans interface :", "figures, CSV, resultats.json"]);
moduleBox(s, 6.1, 3.85, 3.4, 1.0, "sorties/", ["PNG, CSV, resultats.json,", "tableau_comparatif.csv"]);
moduleBox(s, 2.95, 3.85, 2.75, 1.0, "presentation/*.js", ["lisent resultats.json", "produisent les .pptx"]);
arrow(s, 2.55, 1.75, 2.95, 1.75);
arrow(s, 2.55, 3.05, 2.95, 3.05);
arrow(s, 5.7, 1.75, 6.1, 1.75);
arrow(s, 5.7, 3.05, 6.1, 3.05);
arrow(s, 7.8, 3.55, 7.8, 3.85);
arrow(s, 6.1, 4.35, 5.7, 4.35);
txt(s, "Tracés partagés : visualisation.py", { x: 0.5, y: 4.1, w: 2.3, h: 0.6, fontSize: 11, italic: true, color: C.accent6 });
s.addNotes(`${P2.who} : choix principal, back_end.py ne contient aucun code graphique. Il est testé seul, et l'interface comme le script de génération l'appellent via planifier(). Les présentations lisent resultats.json : leurs chiffres sont toujours ceux du code.`);

// 14. Validation
s = content(P2, "Validation : 17 tests et une preuve géométrique");
const tests = [
  [hdr("Domaine testé"), hdr("Vérification")],
  ["Bilan de liaison", "MAPL, Friis, PL(R) = MAPL"],
  ["Motif et SIR", "(i, j), SIR de référence, N minimal"],
  ["Allocation", "aucun canal perdu, équilibre, surplus"],
  ["Carte", "voisins ≠ groupe, distance co-canal = D"],
  ["Saisies", "N, T_act, entiers, latitude refusés"],
  ["Exports", "CSV comparatif, km ↔ GPS"],
];
s.addTable(tests, tableOpts({ x: 0.5, y: 1.2, w: 4.9, colW: [1.6, 3.3], fontSize: 12, rowH: 0.42, objectName: nm("tableau-tests") }));
const geo = [[hdr("N"), hdr("D (km)"), hdr("Min. mesuré"), hdr("Paires")]];
[[3, 27.12, 380], [4, 31.32, 282], [7, 41.43, 147], [9, 46.98, 116], [12, 54.25, 82], [13, 56.46, 69]].forEach(([N, D, p]) => geo.push([`${N}`, fr(D), fr(D), `${p}`]));
s.addTable(geo, tableOpts({ x: 5.7, y: 1.2, w: 3.8, colW: [0.6, 1.0, 1.25, 0.95], fontSize: 12, rowH: 0.36, align: "center", objectName: nm("tableau-geo") }));
txt(s, "Distance minimale entre cellules de même groupe, mesurée sur la carte 7×7 : toujours égale à D.", { x: 5.7, y: 3.85, w: 3.8, h: 0.7, fontSize: 11, italic: true, color: C.accent6 });
relais(s, P3);
s.addNotes(`${P2.who} : étapes 5 et 6 du cycle en V. python -m unittest : 17 tests OK. La vérification géométrique compare toutes les paires de cellules de même groupe : la distance minimale vaut exactement D pour six motifs, ce qui prouve l'algorithme d'affectation. « ${P3.who} va maintenant vous présenter ce que l'outil nous a appris sur le réseau. »`);

// =====================================================================
// PARTIE 3 — Résultats, décision et valeur
s = divider(P3);
s.addNotes(`${P3.who} : « On a un moteur fiable. Voyons ce qu'il nous dit sur le réseau, et quelle décision un ingénieur devrait prendre. »`);

// 15. Tableau comparatif
s = content(P3, "Résultats pour N = 3, 7 et 9");
const rowsC = [[hdr("Motif (N)"), hdr("R (km)"), hdr("D (km)"), hdr("SIR (dB)"), hdr("Canaux / cellule"), hdr("Abonnés / cellule"), hdr("SIR ≥ 17 dB")]];
for (const N of ["3", "7", "9"]) {
  const m = M[N], okN = m.SIR_ok, hl = N === "9" ? { fill: { color: "E3F1EA" } } : {};
  rowsC.push([
    { text: N, options: Object.assign({ bold: true }, hl) },
    { text: fr(m.R_km), options: hl }, { text: fr(m.D_km), options: hl },
    { text: fr(m.SIR_dB), options: Object.assign({ bold: true, color: okN ? HEX.accent3 : HEX.accent4 }, hl) },
    { text: `${fr(m.canaux_par_cellule)} (${m.canaux_min}–${m.canaux_max})`, options: hl },
    { text: fr0(m.Abonnes_cellule), options: hl },
    { text: okN ? "Oui" : "Non", options: Object.assign({ bold: true, color: okN ? HEX.accent3 : HEX.accent4 }, hl) },
  ]);
}
s.addTable(rowsC, tableOpts({ x: 0.5, y: 1.3, w: 9.0, colW: [1.0, 1.05, 1.05, 1.15, 1.85, 1.6, 1.3], fontSize: 14, rowH: 0.5, align: "center", objectName: nm("tableau-comparatif") }));
const lect = [
  ["R identique", `${fr(m9.R_km)} km pour tous les motifs`],
  ["Compromis", "N ↑ : SIR ↑ mais canaux / cellule ↓"],
  ["Conforme au cours", "125 dB, 8,9 / 15,4 / 17,3 dB retrouvés"],
];
lect.forEach(([t, d], k) => {
  const x = 0.5 + k * 3.07;
  hexa(s, x, 3.6, 0.45, P3.color, "", {});
  txt(s, t, { x: x + 0.6, y: 3.62, w: 2.3, h: 0.35, fontSize: 14, bold: true, valign: "middle" });
  txt(s, d, { x, y: 4.12, w: 2.86, h: 0.8, fontSize: 12, color: C.accent6 });
});
s.addNotes(`${P3.who} : le tableau exigé par le sujet, exporté automatiquement dans tableau_comparatif.csv. Les valeurs correspondent à la vérification manuelle : MAPL 125 dB, PL(d0) 91,5 dB, SIR 8,9 / 15,4 / 17,3 dB.`);

// 16. Validation SIR
s = content(P3, "Seul N = 9 tient les 17 dB, de justesse");
const cm = R.comparaison_motifs;
const labelsN = cm.map((r) => `N = ${r.N}`);
s.addChart([
  { type: pres.charts.BAR, data: [{ name: "SIR obtenu (dB)", labels: labelsN, values: cm.map((r) => +r.SIR_dB.toFixed(2)) }],
    options: { chartColors: [HEX.accent2], barGapWidthPct: 60, showValue: true, dataLabelPosition: "inEnd", dataLabelColor: "FFFFFF", dataLabelFormatCode: "0.0" } },
  { type: pres.charts.LINE, data: [{ name: `Seuil ${P.SIR_min_dB} dB`, labels: labelsN, values: cm.map(() => P.SIR_min_dB) }],
    options: { chartColors: [HEX.accent1], lineSize: 2, lineDash: "dash", lineDataSymbol: "none", showValue: false } },
], Object.assign({ x: 0.4, y: 1.15, w: 5.4, h: 3.9, showLegend: true, legendPos: "b", legendFontSize: 11, legendColor: "1A1F24",
  showTitle: true, title: "SIR obtenu par motif (n = 3,5)", titleFontSize: 13, titleColor: "1A1F24", valAxisMinVal: 0, valAxisMaxVal: 22,
  objectName: nm("graphique-sir") }, axisStyle(), chartText));
const sols = [
  [`Marge de ${fr(m9.marge_SIR_dB)} dB`, "Fragile face aux évanouissements et au 2e anneau, ignoré ici."],
  ["Sectorisation 120°", `N = 7 passe à ${fr(sir7s)} dB avec ${m7.canaux_min} à ${m7.canaux_max} canaux par site.`],
  ["Réduire R ?", "Sans effet sur le SIR : D/R reste √(3N)."],
];
sols.forEach(([t, d], k) => {
  const y = 1.3 + k * 1.15;
  hexa(s, 6.1, y + 0.03, 0.42, [HEX.accent1, HEX.accent3, HEX.accent6][k], "", {});
  txt(s, t, { x: 6.65, y, w: 2.85, h: 0.3, fontSize: 14, bold: true });
  txt(s, d, { x: 6.65, y: y + 0.32, w: 2.85, h: 0.75, fontSize: 12, color: C.accent6 });
});
s.addNotes(`${P3.who} : parmi 3, 7, 9, seul N = 9 respecte 17 dB, avec seulement 0,27 dB de marge. C'est conforme mais fragile. La sectorisation est la piste la plus intéressante : on y revient dans la recommandation.`);

// 17. Plan cellulaire
s = content(P3, "Plan cellulaire 7×7 généré (N = 9)");
const planF = path.join(OUT, "plan_cellulaire_N9.png");
const planH = 4.0, planW = planH / pngRatio(planF);
s.addImage({ path: planF, x: 0.5, y: 1.1, w: planW, h: planH,
  altText: "Plan hexagonal 7×7, motif N = 9, groupes G1 à G9 avec canaux et coordonnées GPS fictives", objectName: nm("plan") });
const planFacts = [
  ["49", "cellules, chacune avec son groupe et sa liste de canaux"],
  [`${fr(m9.distance_min_cocanal_grille_km, 1)} km`, "distance co-canal minimale mesurée = D"],
  ["GPS", "coordonnées fictives en axes secondaires et dans le CSV"],
];
const fx = Math.max(7.4, 0.5 + planW + 0.3);
planFacts.forEach(([b, d], k) => {
  const y = 1.25 + k * 1.25;
  txt(s, b, { x: fx, y, w: 9.5 - fx, h: 0.5, fontSize: 24, bold: true, color: P3.color, fontFace: "Cambria" });
  txt(s, d, { x: fx, y: y + 0.5, w: 9.5 - fx, h: 0.7, fontSize: 11, color: C.accent6 });
});
s.addNotes(`${P3.who} : le livrable visuel. La flèche D relie la cellule centrale à son co-canal le plus proche. Chaque hexagone indique son groupe, son numéro et son nombre de canaux ; la légende donne les canaux de chaque groupe.`);

// 18. Capacité et environnement
s = content(P3, "Capacité et environnement : les deux limites");
const dens = [0, 5, 10, 15, 20, 25, 30, 35, 40];
s.addChart(pres.charts.LINE, [
  { name: "Actifs simultanés / cellule", labels: dens.map(String), values: dens.map((d) => Math.round(d * m9.Surface_cellule_km2 * P.T_act)) },
  { name: `Canaux (${m9.canaux_min})`, labels: dens.map(String), values: dens.map(() => m9.canaux_min) },
  { name: `Intervalles de temps (${m9.canaux_min} × 8)`, labels: dens.map(String), values: dens.map(() => m9.canaux_min * TS) },
], Object.assign({ x: 0.4, y: 1.1, w: 4.6, h: 3.95, chartColors: [HEX.accent2, HEX.accent4, HEX.accent1], lineSize: 2, lineDataSymbol: "none",
  showLegend: true, legendPos: "b", legendFontSize: 9, legendColor: "1A1F24", showTitle: true, title: "Demande vs ressources (N = 9)",
  titleFontSize: 12, titleColor: "1A1F24", showCatAxisTitle: true, catAxisTitle: "Densité (ab./km²)", catAxisTitleFontSize: 10, catAxisTitleColor: "6B7A85",
  objectName: nm("graphique-densite") }, axisStyle(), chartText));
const envNames = { "urbain": "Urbain", "sub-urbain": "Sub-urbain", "rural": "Rural" };
const rowsE = [[hdr("Milieu"), hdr("n"), hdr("R (km)"), hdr("Sites"), hdr("N min")]];
for (const [k, e] of Object.entries(ENV)) rowsE.push([envNames[k], fr(e.n, 1), fr(e.R_km), `${e.nb_sites_zone}`, `${e.N_min}`]);
s.addTable(rowsE, tableOpts({ x: 5.3, y: 1.2, w: 4.2, colW: [1.2, 0.6, 0.9, 0.7, 0.8], fontSize: 12, rowH: 0.4, align: "center", objectName: nm("tableau-env") }));
txt(s, [
  { text: "Capacité : ", options: { bold: true } },
  { text: `${fr0(m9.Actifs_cellule)} actifs pour ${m9.canaux_min} canaux ; la couverture seule ne suffit pas.`, options: { breakLine: true } },
  { text: "Environnement : ", options: { bold: true } },
  { text: `en rural R × ${fr(ENV.rural.R_km / ENV.urbain.R_km, 1)} mais N ≥ ${ENV.rural.N_min} pour tenir 17 dB.` },
], { x: 5.3, y: 3.0, w: 4.2, h: 1.9, fontSize: 12.5, paraSpaceAfter: 6 });
s.addNotes(`${P3.who} : la couverture est assurée, mais la demande dépasse largement les ressources dès quelques abonnés par km². Sites comptés pour 1 000 km² et pour la couverture seule.`);

// 19. Recommandation
s = content(P3, "Recommandation : quel déploiement choisir ?");
const opts = [
  ["Option A", "N = 9 omnidirectionnel", [`SIR ${fr(m9.SIR_dB)} dB (marge ${fr(m9.marge_SIR_dB)} dB)`, `${m9.canaux_min}–${m9.canaux_max} canaux par cellule`, `${m9.nb_sites_zone} sites / 1 000 km²`], "Conforme mais fragile", HEX.accent5],
  ["Option B", "N = 7 sectorisé 120°", [`SIR ${fr(sir7s)} dB (marge ${fr(sir7s - P.SIR_min_dB, 1)} dB)`, `${m7.canaux_min}–${m7.canaux_max} canaux par site`, "3 antennes par site"], "Recommandée", HEX.accent3],
  ["Option C", `Densifier : R ≈ ${fr(rDense, 1)} km`, [`demande servie avec 8 IT / canal`, `${sites(rDense)} sites / 1 000 km² au lieu de ${m9.nb_sites_zone}`, "coût d'infrastructure ×4"], "En zone dense", HEX.accent2],
];
opts.forEach(([lab, t, pts, verdict, col], k) => {
  const x = 0.5 + k * 3.05, hl = k === 1;
  card(s, x, 1.2, 2.85, 3.1, hl ? "E3F1EA" : HEX.lt2, hl ? HEX.accent3 : undefined);
  txt(s, lab.toUpperCase(), { x: x + 0.2, y: 1.35, w: 2.4, h: 0.25, fontSize: 10, bold: true, color: C.accent6, charSpacing: 1 });
  txt(s, t, { x: x + 0.2, y: 1.62, w: 2.5, h: 0.6, fontSize: 15, bold: true, color: C.text2 });
  txt(s, pts.map((p, j) => ({ text: p, options: { bullet: { indent: 12 }, breakLine: j < pts.length - 1 } })),
    { x: x + 0.2, y: 2.3, w: 2.5, h: 1.3, fontSize: 11.5, color: C.text1, paraSpaceAfter: 4 });
  s.addText(verdict, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.06, x: x + 0.2, y: 3.75, w: 2.45, h: 0.38,
    fill: { color: col }, line: { color: col, width: 0 }, fontSize: 12, bold: true, color: "FFFFFF", align: "center", valign: "middle", margin: 0, objectName: nm("verdict") });
});
card(s, 0.5, 4.45, 9.0, 0.6, HEX.dk2);
txt(s, [
  { text: "Notre recommandation : ", options: { bold: true, color: "FFFFFF" } },
  { text: "B comme base, complétée par C là où la densité l'exige. L'outil chiffre chaque option en moins d'une milliseconde.", options: { color: HEX.lt2 } },
], { x: 0.7, y: 4.5, w: 8.6, h: 0.5, fontSize: 12.5, valign: "middle" });
s.addNotes(`${P3.who} : c'est ici que l'outil prend sa valeur : il ne se contente pas de calculer, il aide à décider. A respecte le seuil mais sans marge. B gagne 4,77 dB grâce à la sectorisation (2 interféreurs au lieu de 6) et garde plus de canaux par site. C répond à la capacité mais coûte quatre fois plus de sites. Recommandation : B, et C en zone dense.`);

// 20. Démonstration
s = content(P3, "Démonstration en direct");
{
  const f = path.join(CAP, "gui_resultats.png"), h = 3.85, w = h / pngRatio(f);
  s.addShape(pres.shapes.RECTANGLE, { x: 0.45, y: 1.1, w: w + 0.1, h: h + 0.1, fill: { color: "FFFFFF" }, line: { color: "D5DDE0", width: 0.75 }, objectName: nm("cadre") });
  s.addImage({ path: f, x: 0.5, y: 1.15, w, h, altText: "Interface de l'outil : formulaire, résumé et plan cellulaire", objectName: nm("capture") });
  const demoSteps = [
    ["Lancer", "python front_end.py"],
    ["Passer N de 9 à 7", "le SIR passe sous 17 dB"],
    ["Onglet Allocation", "49 cellules, canaux, GPS"],
    ["Exporter", "plan PNG et CSV en un clic"],
  ];
  const x0 = 0.5 + w + 0.35;
  demoSteps.forEach(([t, d], k) => {
    const y = 1.15 + k * 0.97;
    hexa(s, x0, y, 0.42, P3.color, String(k + 1), { fontSize: 12 });
    txt(s, t, { x: x0 + 0.52, y: y + 0.02, w: 9.5 - x0 - 0.52, h: 0.34, fontSize: 12.5, bold: true, valign: "middle" });
    txt(s, d, { x: x0 + 0.52, y: y + 0.4, w: 9.5 - x0 - 0.52, h: 0.45, fontSize: 11, color: C.accent6, fontFace: k === 0 ? MONO : undefined });
  });
}
s.addNotes(`${P3.who} : démonstration en direct (2 min). 1) Lancer python front_end.py. 2) Passer N de 9 à 7 et cliquer Calculer : le SIR passe en rouge sous 17 dB, la carte se recolore. 3) Ouvrir l'onglet Allocation par cellule : chaque cellule a son groupe, ses canaux et ses coordonnées. 4) Exporter le PNG et le CSV. Option : mettre P_sens à −60 dBm pour montrer l'avertissement. Si la démo échoue, cette capture sert de secours.`);

// 21. Valeur et suite
s = content(P3, "Ce que l'outil apporte, et la suite");
const valeur = [
  ["Rapidité", "un scénario en < 1 ms, 5 motifs et 3 milieux comparés en ≈ 3 ms", HEX.accent1],
  ["Fiabilité", "17 tests, preuve géométrique, saisies contrôlées", HEX.accent3],
  ["Traçabilité", "un seul calcul alimente interface, CSV, rapport et slides", HEX.accent2],
  ["Ouverture", "paramètres éditables, exports réutilisables", HEX.accent5],
];
valeur.forEach(([t, d, col], k) => {
  const y = 1.2 + k * 0.92;
  hexa(s, 0.5, y + 0.05, 0.5, col, "", {});
  txt(s, t, { x: 1.2, y, w: 4.3, h: 0.32, fontSize: 14, bold: true });
  txt(s, d, { x: 1.2, y: y + 0.34, w: 4.3, h: 0.5, fontSize: 12, color: C.accent6 });
});
card(s, 5.9, 1.2, 3.6, 3.75, HEX.dk2);
txt(s, "Prochaines étapes", { x: 6.1, y: 1.35, w: 3.2, h: 0.35, fontSize: 15, bold: true, color: C.background1 });
const next = [
  ["Erlang B", "dimensionner avec 2 % de blocage"],
  ["Okumura-Hata", "propagation calibrée par milieu"],
  ["Sectorisation", "intégrée au calcul et à la carte"],
  ["Carte réelle", "superposer le plan sur un fond SIG"],
];
next.forEach(([t, d], k) => {
  const y = 1.85 + k * 0.75;
  txt(s, t, { x: 6.1, y, w: 3.2, h: 0.3, fontSize: 13, bold: true, color: "9FD3DA" });
  txt(s, d, { x: 6.1, y: y + 0.3, w: 3.2, h: 0.35, fontSize: 11.5, color: C.background2 });
});
s.addNotes(`${P3.who} : résumer la valeur : rapide, fiable, traçable, ouvert. Puis montrer qu'on connaît les limites du modèle simplifié et la suite logique : Erlang B, Okumura-Hata, sectorisation dans le calcul, fond de carte réel.`);

// 22. Conclusion
pres.addSection({ title: "Conclusion" });
s = pres.addSlide({ masterName: "FIN", sectionTitle: "Conclusion" });
s.addText("En résumé", { placeholder: "title" });
const concl = [
  ["Une méthode", "Cycle en V : chaque exigence modélisée, implémentée, testée et validée.", P1.color],
  ["Un moteur prouvé", `R = ${fr(m9.R_km)} km, SIR ${fr(m9.SIR_dB)} dB, distance co-canal mesurée = D, 17 tests verts.`, P2.color],
  ["Une décision", "N = 9 est conforme mais fragile : sectoriser, et densifier là où la demande l'exige.", P3.color],
];
concl.forEach(([t, d, col], k) => {
  const y = 1.3 + k * 1.0;
  hexa(s, 0.5, y, 0.62, col, String(k + 1), { fontSize: 17 });
  txt(s, t, { x: 1.35, y: y - 0.02, w: 8.1, h: 0.36, fontSize: 17, bold: true, color: C.background1 });
  txt(s, d, { x: 1.35, y: y + 0.36, w: 8.1, h: 0.5, fontSize: 13, color: C.background2 });
});
txt(s, "Merci de votre attention — questions ?", { x: 0.5, y: 4.3, w: 9.0, h: 0.5, fontSize: 22, bold: true, color: C.background1, fontFace: "Cambria", align: "center" });
txt(s, INTERVENANTS.join("   ·   "), { x: 0.5, y: 4.82, w: 9.0, h: 0.3, fontSize: 12, color: C.background2, align: "center" });
s.addNotes(`${P3.who} conclut sur les trois messages (un par partie), puis ouvre aux questions. Répartition des questions : méthode et exigences → ${P1.who} ; modèles, algorithme et tests → ${P2.who} ; résultats, recommandation et démo → ${P3.who}. Garder l'interface ouverte pour répondre en direct.`);

(async () => {
  const fichier = path.join(OUT, "Soutenance_Planification_GSM.pptx");
  await pres.writeFile({ fileName: fichier });
  await applyTheme(fichier, THEME);
  console.log("Écrit :", fichier);
})();
