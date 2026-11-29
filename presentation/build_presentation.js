// Génère la présentation PowerPoint à partir de ../sorties/resultats.json
// Lancement : node build_presentation.js   (après python generer_resultats.py)
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require("./apply_theme.js");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "sorties");
const R = JSON.parse(fs.readFileSync(path.join(OUT, "resultats.json"), "utf8"));
const P = R.params;
const M = R.motifs;
const ENV = R.environnements;

// ---------- helpers numériques ----------
const fr = (x, d = 2) => Number(x).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const fr0 = (x) => Math.round(x).toLocaleString("fr-FR").replace(/ /g, " ");
const K_HEX = 1.5 * Math.sqrt(3);
const log10 = Math.log10;
const n = P.Pathloss_exp;
const sirN = (N, interf) => 10 * n * log10(Math.sqrt(3 * N)) - 10 * log10(interf);
const m9 = M["9"], m7 = M["7"], m3 = M["3"];
const R_km = m9.R_km;
const actifs = m9.Actifs_cellule;
const can9 = m9.canaux_min;
const TS = 8; // intervalles de temps par porteuse GSM
const rCap = (c) => Math.sqrt(c / (P.Dst_ab * P.T_act * K_HEX));
const rCapTS = rCap(can9 * TS);
const sites = (r) => Math.ceil(P.Surface_zone_km2 / (K_HEX * r * r));
const sirSect7 = sirN(7, 2);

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

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Planification radio d'un réseau GSM 900";
pres.subject = "Mini-projet 2 — Planification et optimisation des réseaux (RT5)";
const C = pres.SchemeColor;

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "TITRE",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.55, w: 5.6, h: 1.6, fontSize: 34, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 3.3, w: 5.4, h: 1.0, fontSize: 15, color: C.background2, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENU",
  background: { color: C.background1 },
  margin: [0.5, 0.5, 0.6, 0.5],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9.0, h: 0.75, fontSize: 26, bold: true, color: C.text2, valign: "middle", margin: 0 }, text: "" } },
    { text: { text: "Planification radio GSM 900 — RT5", options: { x: 0.5, y: 5.22, w: 6, h: 0.25, fontSize: 9, color: C.accent6, margin: 0 } } },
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

// ---------- primitives visuelles ----------
let objId = 0;
const nm = (s) => `${s}-${++objId}`;
function hexa(slide, x, y, size, fill, text, opts = {}) {
  slide.addText(text || "", {
    shape: pres.shapes.HEXAGON, x, y, w: size, h: size * 0.88, fill: { color: fill },
    line: { color: fill, width: 0 }, fontSize: opts.fontSize || 14, bold: true,
    color: opts.color || C.background1, align: "center", valign: "middle", margin: 0,
    objectName: nm("hex"), isTextBox: false, transparency: opts.transparency || 0,
  });
}
function card(slide, x, y, w, h, fill) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: 0.08, fill: { color: fill || C.background2 }, line: { color: fill || C.background2, width: 0 },
    objectName: nm("carte"),
  });
}
function txt(slide, text, o) {
  slide.addText(text, Object.assign({ isTextBox: true, margin: 0, fontSize: 14, color: C.text1, valign: "top", objectName: nm("texte") }, o));
}
const chartText = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt", titleFontFace: "+mn-lt", valAxisTitleFontFace: "+mn-lt", catAxisTitleFontFace: "+mn-lt" };
const axisStyle = () => ({
  catAxisLabelColor: "6B7A85", valAxisLabelColor: "6B7A85", catAxisLabelFontSize: 11, valAxisLabelFontSize: 10,
  valGridLine: { color: "E3E8EA", size: 0.75 }, catGridLine: { style: "none" }, catAxisLineShow: true, valAxisLineShow: false,
  dataLabelFontSize: 10, dataLabelColor: "1A1F24",
});

// =====================================================================
// 1. Titre
pres.addSection({ title: "Introduction" });
let s = pres.addSlide({ masterName: "TITRE", sectionTitle: "Introduction" });
s.addText("Planification radio d'un réseau GSM 900 MHz", { placeholder: "title" });
s.addText("Couverture, réutilisation de fréquences et capacité — étude de dimensionnement présentée à la direction technique", { placeholder: "body" });
txt(s, "Mini-projet 2 · Planification et optimisation des réseaux · RT5 · novembre 2026", { x: 0.6, y: 4.75, w: 6, h: 0.3, fontSize: 11, color: C.background2 });
// cluster de 7 hexagones (motif N = 7) en décor
{
  const sz = 1.05, cx = 7.55, cy = 2.4, dx = sz * 0.75 * 1.0, dy = sz * 0.88;
  const pos = [[0, 0], [0, -1], [0, 1], [-1, -0.5], [-1, 0.5], [1, -0.5], [1, 0.5]];
  const cols = [HEX.accent1, HEX.accent2, HEX.accent5, HEX.accent3, "3A6F7D", "2B5866", HEX.accent2];
  pos.forEach(([a, b], k) => hexa(s, cx + a * dx - sz / 2, cy + b * dy - (sz * 0.88) / 2, sz, cols[k], String(k + 1), { fontSize: 16 }));
}
s.addNotes("Objet : présenter le dimensionnement radio d'un réseau GSM 900 (rayon de cellule, motif de réutilisation, interférence, capacité) et la décision attendue.");

// =====================================================================
// 2. Synthèse
pres.addSection({ title: "Synthèse" });
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Synthèse" });
s.addText("Synthèse : couverture assurée, capacité insuffisante", { placeholder: "title" });
const stats = [
  [`${fr(R_km)} km`, "Rayon de cellule", `Limité par la liaison montante (mobile ${P.P_MS_dBm} dBm), MAPL = ${fr(m9.MAPL_dB, 0)} dB`, C.accent2],
  ["N = 9", "Seul motif conforme", `SIR = ${fr(m9.SIR_dB)} dB ≥ ${P.SIR_min_dB} dB (marge ${fr(m9.marge_SIR_dB)} dB) ; N = 3 et 7 échouent`, C.accent3],
  [`${can9} / ${fr0(actifs)}`, "Canaux vs actifs par cellule", `À ${P.Dst_ab} ab./km², il manque un facteur ≈ ${fr0(actifs / can9)} en capacité`, C.accent4],
];
stats.forEach(([big, lab, det, col], k) => {
  const x = 0.5 + k * 3.07;
  card(s, x, 1.3, 2.86, 2.55);
  txt(s, big, { x: x + 0.25, y: 1.5, w: 2.4, h: 0.85, fontSize: 36, bold: true, color: col, fontFace: "Cambria", valign: "middle" });
  txt(s, lab, { x: x + 0.25, y: 2.4, w: 2.4, h: 0.35, fontSize: 15, bold: true });
  txt(s, det, { x: x + 0.25, y: 2.8, w: 2.4, h: 0.95, fontSize: 12, color: C.accent6 });
});
hexa(s, 0.5, 4.18, 0.62, HEX.accent1, "!", { fontSize: 18 });
txt(s, [
  { text: "Décision demandée : ", options: { bold: true } },
  { text: `valider le motif N = 9 et engager la densification (cellules de capacité de R ≈ ${fr(rCapTS, 1)} km en exploitant les 8 IT par porteuse) ou l'acquisition de spectre supplémentaire.` },
], { x: 1.3, y: 4.12, w: 8.2, h: 0.75, fontSize: 14, valign: "middle" });
s.addNotes("Message principal : la couverture radio est atteinte avec des cellules de 9 km, l'interférence impose N = 9, mais la capacité est très insuffisante pour la densité d'abonnés visée.");

// =====================================================================
// 3. Données d'entrée
pres.addSection({ title: "Modèles" });
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Modèles" });
s.addText("Données d'entrée et hypothèses", { placeholder: "title" });
const hdr = (t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk2 } } });
const rowsP = [
  [hdr("Paramètre"), hdr("Valeur")],
  ["Puissance BTS / mobile", `${P.P_BTS_dBm} / ${P.P_MS_dBm} dBm`],
  ["Sensibilité récepteur", `${P.P_sens_dBm} dBm`],
  ["Gain antennes (forfait)", `${P.G_ant_dB} dB`],
  ["Canaux disponibles Nf", `${P.Nf}`],
  ["Fréquence porteuse", `${P.f_port_MHz} MHz`],
  ["SIR minimal", `${P.SIR_min_dB} dB`],
  ["Densité / taux d'activité", `${P.Dst_ab} ab./km² · ${fr(P.T_act * 100, 0)} %`],
  ["Exposant n / distance d0", `${n} (urbain) · ${P.d0_km} km`],
];
s.addTable(rowsP, { x: 0.5, y: 1.25, w: 4.6, colW: [2.6, 2.0], fontSize: 12, color: HEX.dk1, rowH: 0.36,
  border: { type: "solid", pt: 0.5, color: "D5DDE0" }, fill: { color: "FFFFFF" }, valign: "middle", objectName: nm("tableau-params") });
const hyps = [
  ["Propagation", "Modèle log-distance ; PL(d0) en espace libre (Friis) à 1 km : 91,5 dB."],
  ["Liaison", "Sens le plus défavorable : P_TX = min(P_BTS, P_MS)."],
  ["Interférence", "Premier anneau seul : 6 cellules co-canal."],
  ["Géométrie", "Hexagones parfaits, sans relief ni obstacle."],
];
hyps.forEach(([t, d], k) => {
  const y = 1.25 + k * 0.85;
  hexa(s, 5.5, y + 0.05, 0.5, k % 2 ? HEX.accent2 : HEX.accent1, String(k + 1), { fontSize: 12 });
  txt(s, t, { x: 6.2, y, w: 3.3, h: 0.3, fontSize: 14, bold: true });
  txt(s, d, { x: 6.2, y: y + 0.3, w: 3.3, h: 0.5, fontSize: 12, color: C.accent6 });
});
s.addNotes("Les paramètres sont lus depuis params.json et modifiables dans l'interface. PL(d0) est calculé en espace libre ; il peut être fixé via la clé optionnelle PL_d0_dB.");

// =====================================================================
// 4. Bilan de liaison
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Modèles" });
s.addText("Bilan de liaison : la liaison montante fixe le rayon", { placeholder: "title" });
const steps = [
  ["Puissance utile", `P_TX = min(${P.P_BTS_dBm} ; ${P.P_MS_dBm}) = ${P.P_MS_dBm} dBm`],
  ["Affaiblissement max. admissible", `MAPL = P_TX − P_sens + G_ant = ${P.P_MS_dBm} + ${-P.P_sens_dBm} + ${P.G_ant_dB} = ${fr(m9.MAPL_dB, 0)} dB`],
  ["Modèle log-distance", `PL(d) = PL(d0) + 10·n·log10(d/d0), PL(1 km) = ${fr(m9.PL_d0_dB)} dB`],
  ["Rayon de cellule", `R = d0 · 10^((MAPL − PL(d0)) / 10n) = 10^(${fr(m9.MAPL_dB - m9.PL_d0_dB)} / ${fr(10 * n, 0)})`],
];
steps.forEach(([t, f], k) => {
  const y = 1.2 + k * 0.92;
  hexa(s, 0.5, y + 0.05, 0.62, HEX.dk2, String(k + 1), { fontSize: 15 });
  txt(s, t, { x: 1.3, y, w: 4.9, h: 0.32, fontSize: 14, bold: true });
  txt(s, f, { x: 1.3, y: y + 0.34, w: 4.9, h: 0.45, fontSize: 13, color: C.accent2, fontFace: "Cambria" });
});
card(s, 6.6, 1.2, 2.9, 3.6, HEX.dk2);
txt(s, "Rayon de cellule", { x: 6.85, y: 1.45, w: 2.4, h: 0.35, fontSize: 14, color: C.background2 });
txt(s, `${fr(R_km)} km`, { x: 6.85, y: 1.85, w: 2.5, h: 0.9, fontSize: 40, bold: true, color: C.background1, fontFace: "Cambria", valign: "middle" });
txt(s, `Surface d'une cellule : ${fr(m9.Surface_cellule_km2, 0)} km²\nIndépendant du motif N : R ne dépend que du bilan de liaison et de l'environnement.`,
  { x: 6.85, y: 2.95, w: 2.45, h: 1.7, fontSize: 12, color: C.background2 });
s.addNotes("La BTS émet à 43 dBm mais le mobile à 23 dBm : la liaison montante est limitante de 20 dB, c'est elle qui fixe le rayon.");

// =====================================================================
// 5. Réutilisation et SIR
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Modèles" });
s.addText("Réutilisation des fréquences et interférence co-canal", { placeholder: "title" });
// schéma : cellule serveuse + 6 interféreurs
{
  const sz = 0.7, cx = 2.45, cy = 2.85, rr = 1.35;
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k + Math.PI / 6;
    pts.push([cx + rr * Math.cos(a), cy + rr * 0.95 * Math.sin(a)]);
  }
  pts.forEach(([x, y]) => s.addShape(pres.shapes.LINE, { x: Math.min(cx, x), y: Math.min(cy, y), w: Math.abs(x - cx) || 0.001, h: Math.abs(y - cy) || 0.001,
    flipH: (x < cx) !== (y < cy), line: { color: "B8C4C9", width: 1, dashType: "dash" }, objectName: nm("liaison") }));
  pts.forEach(([x, y]) => hexa(s, x - sz / 2, y - (sz * 0.88) / 2, sz, HEX.accent1, "I", { fontSize: 15 }));
  hexa(s, cx - sz / 2, cy - (sz * 0.88) / 2, sz, HEX.accent2, "S", { fontSize: 15 });
  txt(s, "D", { x: cx + 0.5, y: cy - 0.6, w: 0.3, h: 0.3, fontSize: 13, bold: true, color: C.text2 });
  txt(s, "S : cellule servie · I : 6 co-canaux du 1er anneau", { x: 0.5, y: 4.78, w: 4.2, h: 0.3, fontSize: 11, color: C.accent6 });
}
const forms = [
  ["Motif", "N = i² + i·j + j²  (N = 3, 7, 9…)"],
  ["Distance de réutilisation", "D / R = √(3N)  ⇒  D = R·√(3N)"],
  ["Rapport signal / interférence", "S/I = (D/R)ⁿ / 6\nS/I (dB) = 10·n·log10(D/R) − 10·log10 6"],
];
forms.forEach(([t, f], k) => {
  const y = 1.2 + k * 1.15;
  card(s, 5.0, y, 4.5, 1.0);
  txt(s, t, { x: 5.2, y: y + 0.1, w: 4.1, h: 0.3, fontSize: 14, bold: true });
  txt(s, f, { x: 5.2, y: y + 0.42, w: 4.1, h: 0.55, fontSize: 13, color: C.accent2, fontFace: "Cambria" });
});
txt(s, "Le SIR ne dépend que de N et de n — pas de R.", { x: 5.0, y: 4.65, w: 4.5, h: 0.35, fontSize: 13, italic: true, color: C.text2 });
s.addNotes("Conséquence importante : réduire le rayon de cellule n'améliore pas le SIR dans ce modèle, car D et R diminuent dans le même rapport. Seuls N, n ou la directivité (sectorisation) agissent.");

// =====================================================================
// 6. Tableau comparatif
pres.addSection({ title: "Résultats" });
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Résultats" });
s.addText("Résultats comparés pour N = 3, 7 et 9", { placeholder: "title" });
const rowsC = [[hdr("Motif (N)"), hdr("R (km)"), hdr("D (km)"), hdr("SIR (dB)"), hdr("Canaux / cellule"), hdr("Abonnés / cellule"), hdr("SIR ≥ 17 dB")]];
for (const N of ["3", "7", "9"]) {
  const m = M[N];
  const ok = m.SIR_ok;
  const hl = N === "9" ? { fill: { color: "E3F1EA" } } : {};
  rowsC.push([
    { text: N, options: Object.assign({ bold: true }, hl) },
    { text: fr(m.R_km), options: hl }, { text: fr(m.D_km), options: hl },
    { text: fr(m.SIR_dB), options: Object.assign({ bold: true, color: ok ? HEX.accent3 : HEX.accent4 }, hl) },
    { text: `${fr(m.canaux_par_cellule)} (${m.canaux_min}–${m.canaux_max})`, options: hl },
    { text: fr0(m.Abonnes_cellule), options: hl },
    { text: ok ? "Oui" : "Non", options: Object.assign({ bold: true, color: ok ? HEX.accent3 : HEX.accent4 }, hl) },
  ]);
}
s.addTable(rowsC, { x: 0.5, y: 1.3, w: 9.0, colW: [1.0, 1.05, 1.05, 1.15, 1.85, 1.6, 1.3], fontSize: 14, rowH: 0.5,
  color: HEX.dk1, align: "center", valign: "middle", border: { type: "solid", pt: 0.5, color: "D5DDE0" }, fill: { color: "FFFFFF" }, objectName: nm("tableau-comparatif") });
const lect = [
  ["R constant", `R = ${fr(R_km)} km pour tous les motifs : il ne dépend que du bilan de liaison.`],
  ["Compromis N", "Plus N croît, plus D et le SIR augmentent, mais moins chaque cellule a de canaux."],
  ["Abonnés", `${fr0(m9.Abonnes_cellule)} abonnés par cellule (${fr(m9.Surface_cellule_km2, 0)} km² × ${P.Dst_ab} ab./km²).`],
];
lect.forEach(([t, d], k) => {
  const x = 0.5 + k * 3.07;
  hexa(s, x, 3.6, 0.45, HEX.accent2, "", {});
  txt(s, t, { x: x + 0.6, y: 3.62, w: 2.3, h: 0.35, fontSize: 14, bold: true, valign: "middle" });
  txt(s, d, { x, y: 4.12, w: 2.86, h: 0.9, fontSize: 12, color: C.accent6 });
});
s.addNotes("Canaux par cellule = Nf / N ; la plage entre parenthèses reflète la répartition réelle des 124 canaux (le reste Nf mod N va aux premiers groupes).");

// =====================================================================
// 7. Validation SIR
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Résultats" });
s.addText("Validation du SIR : seul N ≥ 9 franchit le seuil", { placeholder: "title" });
const cm = R.comparaison_motifs;
const labelsN = cm.map((r) => `N = ${r.N}`);
s.addChart([
  { type: pres.charts.BAR, data: [{ name: "SIR obtenu (dB)", labels: labelsN, values: cm.map((r) => +r.SIR_dB.toFixed(2)) }],
    options: { chartColors: [HEX.accent2], barGapWidthPct: 60, showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.0" } },
  { type: pres.charts.LINE, data: [{ name: `Seuil ${P.SIR_min_dB} dB`, labels: labelsN, values: cm.map(() => P.SIR_min_dB) }],
    options: { chartColors: [HEX.accent1], lineSize: 2, lineDash: "dash", lineDataSymbol: "none", showValue: false } },
], Object.assign({ x: 0.4, y: 1.15, w: 5.4, h: 3.9, showLegend: true, legendPos: "b", legendFontSize: 11, legendColor: "1A1F24",
  showTitle: true, title: "SIR obtenu par motif (n = 3,5)", titleFontSize: 13, titleColor: "1A1F24", valAxisMinVal: 0, valAxisMaxVal: 22,
  objectName: nm("graphique-sir") }, axisStyle(), chartText));
txt(s, "Si le seuil n'est pas atteint", { x: 6.1, y: 1.2, w: 3.4, h: 0.35, fontSize: 15, bold: true, color: C.text2 });
const sols = [
  ["Augmenter N", `N = 9 : ${fr(m9.SIR_dB)} dB ; N = 12 : ${fr(cm.find((r) => r.N === 12).SIR_dB)} dB, au prix de canaux par cellule.`],
  ["Sectoriser à 120°", `2 interféreurs au lieu de 6 : N = 7 passe à ${fr(sirSect7)} dB, conforme.`],
  ["Réduire R ?", "Sans effet sur le SIR (D/R fixe) ; utile pour la capacité, pas pour l'interférence."],
];
sols.forEach(([t, d], k) => {
  const y = 1.7 + k * 1.1;
  hexa(s, 6.1, y + 0.03, 0.42, k === 2 ? HEX.accent6 : HEX.accent3, "", {});
  txt(s, t, { x: 6.65, y, w: 2.85, h: 0.3, fontSize: 14, bold: true });
  txt(s, d, { x: 6.65, y: y + 0.32, w: 2.85, h: 0.72, fontSize: 12, color: C.accent6 });
});
s.addNotes("N = 3 (8,9 dB) et N = 7 (15,4 dB) sont refusés. N = 9 passe de justesse (+0,27 dB) : la marge est faible face aux évanouissements, d'où l'intérêt de la sectorisation.");

// =====================================================================
// 8. Plan cellulaire
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Résultats" });
s.addText("Plan cellulaire 7×7 généré — motif N = 9", { placeholder: "title" });
const planPng = fs.readFileSync(path.join(OUT, "plan_cellulaire_N9.png"));
const planRatio = planPng.readUInt32BE(20) / planPng.readUInt32BE(16); // hauteur / largeur (en-tête IHDR)
s.addImage({ path: path.join(OUT, "plan_cellulaire_N9.png"), x: 0.4, y: 1.1, w: 6.95, h: 6.95 * planRatio,
  altText: "Plan hexagonal 7×7, motif N = 9, cellules colorées par groupe de fréquences avec la liste des canaux", objectName: nm("plan") });
const planFacts = [
  ["49", "cellules, chacune avec son groupe et sa liste exacte de canaux"],
  [fr(m9.distance_min_cocanal_grille_km, 1) + " km", "distance minimale mesurée entre co-canaux = D"],
  ["7 + 2", `groupes à ${m9.canaux_max} et ${m9.canaux_min} canaux (${P.Nf} mod 9 = ${P.Nf % 9})`],
];
planFacts.forEach(([b, d], k) => {
  const y = 1.25 + k * 1.25;
  txt(s, b, { x: 7.6, y, w: 1.9, h: 0.5, fontSize: 24, bold: true, color: C.accent2, fontFace: "Cambria" });
  txt(s, d, { x: 7.6, y: y + 0.5, w: 1.9, h: 0.7, fontSize: 11, color: C.accent6 });
});
s.addNotes("Le back_end affecte les groupes par un réseau de translation (i, j) = (3, 0) : deux cellules ont le même groupe si et seulement si elles sont séparées d'un vecteur de ce réseau. La vérification automatique sur la grille donne une distance minimale co-canal égale à D.");

// =====================================================================
// 9. Allocation
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Résultats" });
s.addText("Allocation des 124 canaux : entrelacée retenue", { placeholder: "title" });
const allocCols = [
  ["Allocation contiguë", "G1 : canaux 1 à 14 · G2 : 15 à 28 …", ["Simple à mettre en œuvre", "Canaux adjacents dans une même cellule : interférence de canal adjacent concentrée"], HEX.accent6],
  ["Allocation entrelacée (retenue)", "G1 : 1, 10, 19, 28 … 118 · G2 : 2, 11, 20 …", ["Écart de 9 canaux (1,8 MHz) entre porteuses d'une cellule", "Canaux adjacents répartis entre cellules différentes"], HEX.accent2],
];
allocCols.forEach(([t, ex, pts, col], k) => {
  const x = 0.5 + k * 4.6;
  card(s, x, 1.2, 4.4, 2.75);
  hexa(s, x + 0.2, 1.38, 0.5, col, k ? "✓" : "", { fontSize: 14 });
  txt(s, t, { x: x + 0.85, y: 1.38, w: 3.4, h: 0.45, fontSize: 15, bold: true, valign: "middle" });
  txt(s, ex, { x: x + 0.25, y: 2.0, w: 3.95, h: 0.4, fontSize: 12, color: C.accent2, fontFace: "Cambria" });
  txt(s, pts.map((p, i) => ({ text: p, options: { bullet: true, breakLine: i < pts.length - 1 } })),
    { x: x + 0.25, y: 2.5, w: 3.95, h: 1.35, fontSize: 13, paraSpaceAfter: 6 });
});
txt(s, [
  { text: "Équilibrage : ", options: { bold: true } },
  { text: `124 = 9 × 13 + 7 → les 7 canaux restants vont aux groupes G1 à G7 (14 canaux), G8 et G9 en ont 13. Aucun canal perdu ; l'export CSV donne la liste exacte par cellule.` },
], { x: 0.5, y: 4.2, w: 9.0, h: 0.75, fontSize: 13 });
s.addNotes("Les deux stratégies sont implémentées (paramètre allocation dans params.json ou liste déroulante de l'interface).");

// =====================================================================
// 10. Densité
pres.addSection({ title: "Analyse" });
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Analyse" });
s.addText("Impact de la densité d'abonnés sur les canaux", { placeholder: "title" });
const dens = [0, 5, 10, 15, 20, 25, 30, 35, 40];
s.addChart(pres.charts.LINE, [
  { name: "Actifs simultanés / cellule", labels: dens.map((d) => `${d}`), values: dens.map((d) => Math.round(d * m9.Surface_cellule_km2 * P.T_act)) },
  { name: `Canaux disponibles (${can9})`, labels: dens.map((d) => `${d}`), values: dens.map(() => can9) },
  { name: `Intervalles de temps (${can9} × 8)`, labels: dens.map((d) => `${d}`), values: dens.map(() => can9 * TS) },
], Object.assign({ x: 0.4, y: 1.15, w: 5.6, h: 3.9, chartColors: [HEX.accent2, HEX.accent4, HEX.accent1], lineSize: 2, lineDataSymbol: "none",
  showLegend: true, legendPos: "b", legendFontSize: 10, legendColor: "1A1F24", showTitle: true, title: "Besoin vs ressources (N = 9, R = 9,04 km)",
  titleFontSize: 13, titleColor: "1A1F24", showCatAxisTitle: true, catAxisTitle: "Densité (ab./km²)", catAxisTitleFontSize: 11, catAxisTitleColor: "6B7A85",
  objectName: nm("graphique-densite") }, axisStyle(), chartText));
const densFacts = [
  [fr(m9.densite_max_ab_km2), "ab./km² : densité maximale servie aujourd'hui (13 canaux)"],
  [`${fr(rCap(can9), 1)} km`, `rayon compatible avec ${P.Dst_ab} ab./km² à 13 canaux (${sites(rCap(can9))} sites / 1 000 km²)`],
  [`${fr(rCapTS, 1)} km`, `avec 8 IT par porteuse, soit ${can9 * TS} canaux (${sites(rCapTS)} sites / 1 000 km²)`],
];
densFacts.forEach(([b, d], k) => {
  const y = 1.2 + k * 1.25;
  txt(s, b, { x: 6.3, y, w: 3.2, h: 0.5, fontSize: 24, bold: true, color: k ? C.accent2 : C.accent4, fontFace: "Cambria" });
  txt(s, d, { x: 6.3, y: y + 0.5, w: 3.2, h: 0.7, fontSize: 12, color: C.accent6 });
});
s.addNotes("Le besoin croît linéairement avec la densité (actifs = surface × densité × T_act) tandis que les canaux sont fixés par Nf / N. Pour la suite, un dimensionnement Erlang B avec un taux de blocage cible (2 %) affinera ces chiffres.");

// =====================================================================
// 11. Environnement
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Analyse" });
s.addText("Environnement : rayon de cellule et nombre de sites", { placeholder: "title" });
const envNames = { "urbain": "Urbain", "sub-urbain": "Sub-urbain", "rural": "Rural" };
const rowsE = [[hdr("Environnement"), hdr("n"), hdr("R (km)"), hdr("Sites / 1 000 km²"), hdr("SIR à N = 9"), hdr("N min")]];
for (const [k, e] of Object.entries(ENV)) {
  rowsE.push([envNames[k], fr(e.n, 1), fr(e.R_km), `${e.nb_sites_zone}`,
    { text: `${fr(e.SIR_dB)} dB`, options: { bold: true, color: e.SIR_ok ? HEX.accent3 : HEX.accent4 } }, `${e.N_min}`]);
}
s.addTable(rowsE, { x: 0.5, y: 1.2, w: 5.6, colW: [1.4, 0.5, 0.8, 1.1, 1.0, 0.8], fontSize: 12, rowH: 0.48, color: HEX.dk1,
  align: "center", valign: "middle", border: { type: "solid", pt: 0.5, color: "D5DDE0" }, fill: { color: "FFFFFF" }, objectName: nm("tableau-env") });
s.addChart(pres.charts.BAR, [{ name: "Rayon (km)", labels: Object.keys(ENV).map((k) => envNames[k]), values: Object.values(ENV).map((e) => +e.R_km.toFixed(2)) }],
  Object.assign({ x: 6.3, y: 1.1, w: 3.3, h: 2.6, chartColors: [HEX.accent2], barGapWidthPct: 70, showValue: true, dataLabelPosition: "outEnd",
    dataLabelFormatCode: "0.0", showLegend: false, showTitle: true, title: "Rayon de cellule (km)", titleFontSize: 12, titleColor: "1A1F24",
    valAxisHidden: true, valGridLine: { style: "none" }, objectName: nm("graphique-env") }, Object.assign(axisStyle(), { valGridLine: { style: "none" } }), chartText));
txt(s, [
  { text: "Lecture : ", options: { bold: true } },
  { text: `en rural, un exposant plus faible (n = 2,7) donne des cellules ${fr(ENV.rural.R_km / ENV.urbain.R_km, 1)} fois plus grandes et ${ENV.urbain.nb_sites_zone - ENV.rural.nb_sites_zone} sites de moins, mais l'interférence porte aussi plus loin : il faut N ≥ ${ENV.rural.N_min} pour tenir 17 dB. En urbain, la capacité, plus que la couverture, fixe le nombre de sites.` },
], { x: 0.5, y: 3.9, w: 9.0, h: 1.1, fontSize: 13 });
s.addNotes("Le nombre de sites est donné ici pour la couverture seule. En zone dense, le critère de capacité (diapositive précédente) impose beaucoup plus de sites.");

// =====================================================================
// 12. Outil
s = pres.addSlide({ masterName: "CONTENU", sectionTitle: "Analyse" });
s.addText("L'outil Python développé", { placeholder: "title" });
const blocs = [
  ["params.json", "Paramètres modifiables et sauvegardés"],
  ["back_end.py", "Bilan de liaison, D, SIR, capacité, grille hexagonale, allocation"],
  ["front_end.py", "Interface Tkinter : saisie, calcul, plan, tableaux, exports"],
  ["Sorties", "PNG légendés, CSV d'allocation et comparatif, resultats.json"],
];
blocs.forEach(([t, d], k) => {
  const x = 0.5 + k * 2.35;
  card(s, x, 1.35, 2.05, 1.7, k === 1 ? HEX.dk2 : HEX.lt2);
  txt(s, t, { x: x + 0.15, y: 1.5, w: 1.75, h: 0.4, fontSize: 15, bold: true, color: k === 1 ? C.background1 : C.text2, fontFace: "Cambria" });
  txt(s, d, { x: x + 0.15, y: 1.95, w: 1.75, h: 1.3, fontSize: 12, color: k === 1 ? C.background2 : C.accent6 });
  if (k < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.08, y: 2.05, w: 0.24, h: 0.3, fill: { color: HEX.accent1 }, line: { color: HEX.accent1, width: 0 }, objectName: nm("fleche") });
});
const checks = [
  ["17 tests unitaires", "MAPL, Friis, SIR, N minimal, allocation sans perte, saisies, exports"],
  ["Vérification géométrique", "Distance co-canal mesurée sur la grille = D pour N = 3, 4, 7, 9, 12, 13"],
  ["Options réalisées", "Comparaison des motifs et des environnements, coordonnées GPS fictives"],
];
checks.forEach(([t, d], k) => {
  const x = 0.5 + k * 3.07;
  hexa(s, x, 3.75, 0.45, HEX.accent3, "✓", { fontSize: 12 });
  txt(s, t, { x: x + 0.6, y: 3.77, w: 2.3, h: 0.4, fontSize: 14, bold: true, valign: "middle" });
  txt(s, d, { x, y: 4.3, w: 2.86, h: 0.75, fontSize: 12, color: C.accent6 });
});
s.addNotes("Lancement : python front_end.py (interface) ou python generer_resultats.py (génération des figures et du JSON utilisé par cette présentation).");

// =====================================================================
// 13. Recommandations
pres.addSection({ title: "Conclusion" });
s = pres.addSlide({ masterName: "FIN", sectionTitle: "Conclusion" });
s.addText("Recommandations et prochaines étapes", { placeholder: "title" });
const recos = [
  ["Retenir N = 9", `Seul motif conforme (${fr(m9.SIR_dB)} dB). Alternative : N = 7 sectorisé à 120° (${fr(sirSect7)} dB) qui offre ${m7.canaux_min} à ${m7.canaux_max} canaux par cellule.`],
  ["Dimensionner par la capacité", `Exploiter les 8 IT par porteuse et réduire le rayon à ≈ ${fr(rCapTS, 1)} km en zone dense (≈ ${sites(rCapTS)} sites / 1 000 km² contre ${m9.nb_sites_zone} pour la seule couverture).`],
  ["Affiner l'étude", "Erlang B avec un taux de blocage de 2 %, modèle Okumura-Hata calibré, relevés terrain et contrôle de puissance."],
];
recos.forEach(([t, d], k) => {
  const y = 1.35 + k * 1.2;
  hexa(s, 0.5, y, 0.7, [HEX.accent1, HEX.accent2, HEX.accent5][k], String(k + 1), { fontSize: 18 });
  txt(s, t, { x: 1.45, y: y - 0.02, w: 8.0, h: 0.38, fontSize: 17, bold: true, color: C.background1 });
  txt(s, d, { x: 1.45, y: y + 0.38, w: 8.0, h: 0.7, fontSize: 13, color: C.background2 });
});
s.addNotes("Décision attendue : valider N = 9 (ou N = 7 sectorisé) et l'engagement d'une phase de densification ciblée sur les zones urbaines.");

// ---------- écriture ----------
(async () => {
  const fichier = path.join(OUT, "Presentation_Planification_GSM.pptx");
  await pres.writeFile({ fileName: fichier });
  await applyTheme(fichier, THEME);
  console.log("Écrit :", fichier);
})();
