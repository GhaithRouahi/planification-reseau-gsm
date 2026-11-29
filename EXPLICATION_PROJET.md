# GSM Radio Planning Tool: How the Project Works

This document explains what the project does, how each part was built, and why the results come out the way they do. It covers the radio theory, the code, and the analysis.

---

## 1. The problem

The assignment (Mini-projet 2, RT5) asks for a Python tool that plans a GSM cellular network. Given a set of radio parameters, the tool must:

1. compute the **cell radius R** and the **reuse distance D** for a chosen reuse pattern N;
2. check the **co-channel interference** constraint (SIR ≥ SIR_min);
3. estimate the **channels and subscribers per cell**;
4. generate a **hexagonal map** of the network, give every cell a frequency group *and its exact list of channels*, and export it as a PNG (at least 7×7 cells);
5. support all of this with a **PowerPoint presentation** written for management.

The work follows a small software cycle, as the assignment suggests:

| Stage | File(s) |
|---|---|
| Specification (parameters) | `params.json` |
| Core calculations (back end) | `back_end.py` |
| Interface and visualisation (front end) | `front_end.py`, `visualisation.py` |
| Validation | `test_back_end.py`, `generer_resultats.py`, the presentation |

---

## 2. Project layout

```
projet_ds/
├── params.json                 input parameters (editable)
├── back_end.py                 all radio calculations, grid, channel allocation
├── visualisation.py            matplotlib drawings (map, comparison charts)
├── front_end.py                Tkinter graphical interface
├── generer_resultats.py        batch script: writes every figure and result file
├── test_back_end.py            unit tests
├── README.md                   short usage guide
├── EXPLICATION_PROJET.md       this document
├── presentation/
│   ├── build_presentation.js   builds the PowerPoint from the results
│   └── apply_theme.js          applies the colour theme to the .pptx
└── sorties/                    generated outputs
    ├── plan_cellulaire_N3.png / _N7.png / _N9.png
    ├── allocation_N3.csv / _N7.csv / _N9.csv
    ├── tableau_comparatif.csv
    ├── comparaison_motifs.png
    ├── impact_densite.png
    ├── resultats.json
    └── Presentation_Planification_GSM.pptx
```

### How the pieces connect

```
params.json ──► back_end.py ──┬──► front_end.py (interactive window)
                              │        └─ uses visualisation.py
                              │
                              └──► generer_resultats.py (no window)
                                       ├─ uses visualisation.py
                                       └─► sorties/*.png, *.csv, resultats.json
                                                              │
                                                              ▼
                                         presentation/build_presentation.js
                                                              │
                                                              ▼
                                         sorties/Presentation_Planification_GSM.pptx
```

`back_end.py` contains **no graphics code**. Because of that, it can be tested on its own and reused by both the GUI and the batch script. The presentation reads its numbers from `resultats.json`, so the slides always match what the code computed.

---

## 3. Input parameters (`params.json`)

```json
{
  "P_BTS_dBm": 43,        "P_MS_dBm": 23,       "P_sens_dBm": -100,
  "Nf": 124,              "f_port_MHz": 900,    "N": 9,
  "SIR_min_dB": 17,       "Dst_ab": 20,         "T_act": 0.10,
  "Pathloss_exp": 3.5,    "d0_km": 1,
  "G_ant_dB": 2,          "PL_d0_dB": null,     "allocation": "entrelacee",
  "grille_lignes": 7,     "grille_colonnes": 7, "Surface_zone_km2": 1000
}
```

The first eleven keys are the ones required by the assignment. The others are **optional additions**:

| Key | Meaning |
|---|---|
| `G_ant_dB` | Fixed antenna gain (2 dB, as stated in the assignment) |
| `PL_d0_dB` | Reference loss at d0. `null` means "compute it as free-space loss" (see §4.1) |
| `allocation` | `"contigue"` (contiguous) or `"entrelacee"` (round-robin) |
| `grille_lignes`, `grille_colonnes` | Size of the hexagonal map |
| `Surface_zone_km2` | Area used to estimate how many sites are needed |
| `lat0_deg`, `lon0_deg` | Fictional GPS reference point at the centre of the map (see §6.5) |

When the file is loaded, `charger_params()` fills any missing optional key with a default value. `valider_params()` then rejects bad input with a clear message, for example:

- N that cannot be written as i² + ij + j²;
- `T_act` outside the range 0 to 1;
- N larger than Nf;
- a negative density;
- a decimal value in a whole-number field (`Nf`, `N`, grid size): `124.7` is refused instead of being silently cut to 124;
- a reference latitude or longitude outside the valid range.

---

## 4. The radio models and how they are implemented

All examples below use the default parameters (urban, n = 3.5).

### 4.1 Link budget and cell radius

**Transmit power.** Take the weaker of the two directions, because the link must work both ways:

```
P_TX = min(P_BTS, P_MS) = min(43, 23) = 23 dBm
```

The mobile is 20 dB weaker than the base station, so the **uplink is the limiting direction**.

**Maximum allowable path loss (MAPL):**

```
MAPL = P_TX − P_sens + G_ant = 23 − (−100) + 2 = 125 dB
```

**Log-distance propagation model:**

```
PL(d) = PL(d0) + 10 · n · log10(d / d0)
```

**Choosing PL(d0).** The assignment lets us either fix PL(d0) or compute it in free space. We compute it with the Friis free-space formula at d0 = 1 km and f = 900 MHz:

```
PL(d0) = 20 · log10(4π · d0 / λ),   λ = c / f = 0.333 m
       = 91.53 dB
```

**Cell radius.** Solving PL(R) = MAPL for R gives:

```
R = d0 · 10^((MAPL − PL(d0)) / (10 · n))
  = 1 · 10^((125 − 91.53) / 35)
  = 9.04 km
```

In code, this is handled by `puissance_tx()`, `mapl()`, `fspl_db()`, `pathloss()` and `rayon_cellule()`.

> **Note on rounding:** the exact free-space value gives R = 9.04 km. If PL(d0) is rounded to 91.5 dB, as some worked solutions do, R ≈ 9.06 km. Setting `"PL_d0_dB": 91.5` in `params.json` reproduces that figure.

> **R does not depend on N.** It depends only on the link budget and the environment (n). That is why every row of the comparison table has the same R.

### 4.2 Reuse pattern and reuse distance

A valid pattern size is any N = i² + i·j + j²: for example 1, 3, 4, 7, 9, 12, 13. `trouver_ij(N)` searches for the matching pair (i, j):

| N | i, j |
|---|---|
| 3 | 1, 1 |
| 7 | 2, 1 |
| 9 | 3, 0 |

`trouver_ij(N)` returns `None` when no such pair exists (for example N = 5), and validation then rejects that N.

In a hexagonal layout, the ratio between reuse distance and radius is:

```
q = D / R = √(3N)      ⇒      D = R · √(3N)
```

For N = 9: D = 9.04 × √27 = **46.98 km**.

### 4.3 Signal-to-interference ratio (SIR)

Only the **6 co-channel cells of the first ring** are counted. Each one is at about distance D, and the wanted signal comes from distance R:

```
S/I (linear) = (D/R)^n / 6
S/I (dB)     = 10 · n · log10(D/R) − 10 · log10(6)
```

For N = 9 with n = 3.5: 10 × 3.5 × log10(5.196) − 7.78 = **17.27 dB**. That is at least 17 dB, so the pattern is accepted.

`N_minimal()` loops over the valid N values and returns the smallest one that meets the threshold. With the default parameters it returns 9.

> **Important point for the analysis:** in this model the SIR depends only on **N and n**, not on R. If cells get smaller, D shrinks in the same proportion, so D/R stays the same. Reducing R therefore helps *capacity* but **does nothing for interference**.

### 4.4 Capacity

```
Channels per cell   = Nf / N = 124 / 9 = 13.78   (in practice 13 or 14, see §5)
Cell surface        = (3√3 / 2) · R² = 2.598 × 9.04² = 212.4 km²
Subscribers / cell  = Surface × Dst_ab = 212.4 × 20 = 4 247
Active users / cell = Subscribers × T_act = 424.7
```

The assignment asks us to compare the number of active users with the number of channels. Here **424.7 active users compete for 13 channels**, so the network has far too little capacity. The code also computes figures used in the analysis:

- **Maximum density served**: 13 channels can serve only 0.61 subscribers per km².
- **Capacity radius**: the largest R for which active users ≤ channels, `R_cap = √(C / (Dst_ab · T_act · 2.598))`.
- **Sites needed**: zone area ÷ cell surface.

---

## 5. Frequency allocation (`allouer_canaux`)

The Nf = 124 channels are split into N groups, one group per cell of the pattern. Two strategies are implemented.

**Contiguous**: each group gets a block of consecutive channel numbers.

```
G1: 1–14    G2: 15–28    ...    G8: 99–111    G9: 112–124
```

This is simple, but channels next to each other in frequency end up in the same cell, which concentrates adjacent-channel interference.

**Round-robin** (`entrelacee`, the default): channels are dealt out one at a time, like cards.

```
channel 1 → G1, channel 2 → G2, ..., channel 9 → G9, channel 10 → G1, ...
G1: 1, 10, 19, 28, ..., 118
```

Inside a cell, the channels are 9 numbers apart (1.8 MHz in GSM), and neighbouring channel numbers are spread across different cells.

**Remainder.** 124 = 9 × 13 + 7. The 7 leftover channels go to the **first** groups, as the assignment requires: G1 to G7 get 14 channels, G8 and G9 get 13. No channel is lost, and group sizes differ by at most 1.

---

## 6. The hexagonal grid and assigning groups to cells

This is the hardest part of the project. Each cell must receive a group so that **two cells with the same group are never closer than D**.

### 6.1 Coordinates

The cells are pointy-top hexagons. The grid is described in two ways:

- **offset coordinates** (row, column): easy for building a 7×7 rectangle. Odd rows are shifted half a cell to the right (the "odd-r" layout).
- **axial coordinates** (q, r): needed for the maths, because the hexagonal lattice becomes a regular 2-D integer lattice.

`offset_vers_axial()` converts between the two. `axial_vers_xy()` gives the centre position in km:

```
x = R · √3 · (q + r/2)
y = R · 1.5 · r
```

The distance between the centres of neighbouring cells is R√3, as expected for hexagons of radius R.

### 6.2 The reuse lattice (class `AffecteurMotif`)

To reach the nearest co-channel cell, you move i cells in one direction, turn 60°, and move j cells. In axial coordinates, this move is the vector:

```
v1 = (i, j)
```

Turning it by 60° gives the second basis vector:

```
v2 = (−j, i + j)
```

The positions of all cells that **share a group** with cell (0, 0) form the lattice `m·v1 + n·v2` for whole numbers m and n. The area of this lattice's base parallelogram is `det[v1 v2] = i² + ij + j² = N`. So each parallelogram holds exactly N cells, and that gives exactly N groups.

**Algorithm**:

1. For any cell (q, r), solve `(q, r) = m·v1 + n·v2` for real numbers m and n, using the inverse of the 2×2 matrix:
   ```
   m = ((i+j)·q + j·r) / N
   n = (−j·q + i·r) / N
   ```
2. Round m and n down and subtract `⌊m⌋·v1 + ⌊n⌋·v2`. What remains is the cell's **representative** inside the base parallelogram (`_representant()`).
3. Two cells belong to the same group **if and only if** they have the same representative.
4. To number the groups, visit cells in order of distance from the origin. The first time a representative appears, it gets the next group number. As a result, the central cluster is labelled G1 to GN.

This method works for **any** valid N (3, 4, 7, 9, 12, 13...). We did not use a simpler formula such as `(a·q + b·r) mod N`, because that kind of formula fails for N = 9 with (i, j) = (3, 0): it can only produce multiples of 3.

### 6.3 Building the map (`generer_grille`)

For each of the 7 × 7 positions, the code:

1. converts (row, column) to (q, r), then shifts so that the central cell is (0, 0);
2. computes its (x, y) position in km;
3. gets its group from `AffecteurMotif`;
4. attaches **the exact channel list** of that group.

The result is a list of `Cellule` objects:

```
id, ligne, colonne, q, r, x_km, y_km, groupe, canaux[], lat_deg, lon_deg
```

This is what the assignment means by "its group and the exact list of channels, not just a colour".

### 6.4 Automatic check

`distance_min_cocanal()` measures the smallest distance between two cells of the same group on the generated map. The tests confirm that it **equals D exactly** for N = 3, 4, 7, 9, 12 and 13. The tests also check that the six neighbours of every cell all belong to different groups.

### 6.5 Fictional GPS coordinates

Each cell also receives a latitude and longitude, so the plan can be read like a real site list. The map centre is placed at a **fictional** reference point (`lat0_deg`, `lon0_deg` in `params.json`). Then `km_vers_gps()` converts each km offset with a local equirectangular projection:

```
lat = lat0 + y_km / 111.32
lon = lon0 + x_km / (111.32 · cos(lat0))
```

`gps_vers_km()` does the reverse. Over a map about 100 km wide, this approximation is accurate enough. The coordinates appear in the allocation CSV, in the GUI's allocation tab, and as secondary axes on the PNG map (longitude on top, latitude on the right).

---

## 7. Putting it together: `calculer()` and `planifier()`

`calculer(params, N=None, n=None)` runs the whole chain and returns a `Resultats` object containing:

- P_TX, MAPL, PL(d0), R, D, D/R;
- SIR (linear and dB), pass/fail, margin, minimum N;
- channels per cell (exact value, minimum and maximum), surface, subscribers, active users;
- capacity radius, maximum density served, number of sites, number of clusters.

If MAPL ≤ PL(d0), the link budget does not even reach the reference distance d0. The calculation still runs, but R is then an extrapolation below d0, outside the range where the model is valid. In that case `calculer()` adds a message to `avertissements`. The message is printed in the console summary and shown in a warning dialog in the GUI.

The optional `N` and `n` arguments override the values in the parameters. This makes comparisons easy:

- `comparer_motifs()` calls `calculer()` for N = 3, 4, 7, 9, 12;
- `comparer_environnements()` calls it for urban (3.5), suburban (3.0) and rural (2.7).

`planifier(params)` is what the interfaces call. It returns:

```
(results, allocation, grid)
```

Other helpers:

- `resume_texte()` formats the results as readable text;
- `exporter_allocation_csv()` writes one row per cell with its channels.

You can run `python back_end.py` on its own to print a summary to the console.

---

## 8. Visualisation (`visualisation.py`)

Both the GUI and the batch script use this module.

- **`tracer_plan()`** draws the cell map. Each hexagon is coloured by group and labelled with:
  - its group (`G4`),
  - its cell number,
  - its channel count.

  A double arrow marked **D** joins the central cell to its nearest co-channel cell, which shows the reuse distance on the map. The title gives N, (i, j), R, D, the SIR and whether it passes. A legend on the right lists every group with its channels; a contiguous range is shortened to `1–14`.
- **`tracer_comparaison_motifs()`** draws two bar charts: the SIR for each N with the threshold as a dashed line (green bars pass, red bars fail), and channels per cell for each N.
- **`tracer_densite()`** plots active users per cell against subscriber density, with a line showing how many channels are available.

The group colours come from a fixed palette. Because every hexagon also shows its group as text, the map remains readable in black-and-white or for colour-blind readers.

---

## 9. The graphical interface (`front_end.py`)

Run it with `python front_end.py`.

**Left panel**
- Drop-down lists for **N** (only valid values), **environment** (choosing one fills in the exponent n automatically) and **allocation strategy**.
- Input boxes for every parameter. Leave `PL(d0)` empty to use free-space loss.
- Buttons:
  - **Calculer** recomputes everything;
  - **Charger** opens another JSON file;
  - **Sauvegarder** writes the parameters back to `params.json`;
  - **Exporter PNG** saves the map at 150 dpi;
  - **Exporter CSV** saves the allocation.

**Tabs**

| Tab | Content |
|---|---|
| Résultats et plan cellulaire | Text summary of all results, plus the hexagonal map with a zoom/pan toolbar |
| Allocation par cellule | Table: cell, row, column, x, y, latitude, longitude, group, number of channels, **full channel list** |
| Comparaison des motifs | Table and charts for N = 3, 4, 7, 9, 12, with a button to export the table as CSV |
| Environnements et densité | Urban / suburban / rural table and the density chart |

Input is checked before every calculation, and errors appear in a message box. Parameters are written to disk only when you click "Sauvegarder".

---

## 10. Batch generation (`generer_resultats.py`)

Run it with `python generer_resultats.py`. It creates the `sorties/` folder and writes:

- the 7×7 maps for **N = 3, 7 and 9** (the three values required for the report) as PNG, with matching CSV allocations;
- `comparaison_motifs.png` and `impact_densite.png`;
- `tableau_comparatif.csv`, the N = 3, 7, 9 comparison table required for the report (R, D, SIR, pass/fail, channels, subscribers, active users);
- `resultats.json`, which holds every computed value. The presentation is built from this file.

If MAPL ≤ PL(d0), it prints a warning first (see §7).

It also prints a summary to the console.

---

## 11. Tests (`test_back_end.py`)

Run them with `python -m unittest -v test_back_end`. There are 17 tests, and all pass. They check:

- **Link budget**: MAPL = 125 dB, free-space loss at 1 km and 900 MHz ≈ 91.5 dB, and that computing PL(R) gives back exactly MAPL.
- **Pattern**: the (i, j) pairs; textbook SIR values (N = 7, n = 4 gives 18.66 dB); the minimum N.
- **Allocation**: every channel from 1 to Nf is used exactly once, groups differ in size by at most 1, and the extra channels go to the first groups.
- **Grid**: 49 cells, all N groups present, the smallest co-channel distance equals D, and neighbouring cells always belong to different groups.
- **Validation**: an invalid N or `T_act`, a decimal value in a whole-number field, or an out-of-range latitude is rejected; the MAPL ≤ PL(d0) warning is raised when it should be, and only then.
- **Exports**: the comparison CSV has rows for N = 3, 7, 9 with the right values; converting km → GPS → km gives back the original position, and the centre cell sits exactly on the reference point.

---

## 12. Results

### Required comparison table (n = 3.5)

| N | R (km) | D (km) | SIR (dB) | Channels / cell | Subscribers / cell | SIR ≥ 17 dB |
|---|---|---|---|---|---|---|
| 3 | 9.04 | 27.12 | 8.92 | 41.33 (41–42) | 4 247 | No |
| 7 | 9.04 | 41.43 | 15.36 | 17.71 (17–18) | 4 247 | No |
| 9 | 9.04 | 46.98 | 17.27 | 13.78 (13–14) | 4 247 | **Yes** |

### Analysis

1. **SIR check.** Only N = 9 meets the threshold, with a margin of just +0.27 dB. Options when the threshold is not met:
   - **Increase N**: N = 12 gives 19.45 dB, but with fewer channels per cell.
   - **Use 120° sectors**: each sector sees only 2 interferers instead of 6. N = 7 then reaches 20.13 dB, which passes, and keeps 17–18 channels per cell.
   - **Reduce R**: this does not help the SIR, as explained in §4.3.
2. **Effect of subscriber density.** Active users grow in direct proportion to density. With 13 channels, a 9 km cell can serve only 0.61 subscribers per km². At 20 subscribers per km², the cell radius would have to fall to about 1.6 km, or about 4.5 km if each GSM carrier's 8 timeslots are counted (13 × 8 = 104 channels).
3. **Effect of the environment.**

   | Environment | n | R (km) | Sites per 1 000 km² | SIR at N = 9 | Minimum N |
   |---|---|---|---|---|---|
   | Urban | 3.5 | 9.04 | 5 | 17.27 dB | 9 |
   | Suburban | 3.0 | 13.05 | 3 | 13.69 dB | 16 |
   | Rural | 2.7 | 17.36 | 2 | 11.54 dB | 25 |

   A lower exponent gives larger cells and fewer sites. However, interference also travels further, so a larger N is needed. In dense areas, the number of sites is set by capacity, not coverage.

---

## 13. The presentation

`presentation/build_presentation.js` uses the `pptxgenjs` library. It reads `sorties/resultats.json` and builds the 13 slides, so every number on a slide comes from the code. The slides follow the structure of a report to management:

| # | Slide |
|---|---|
| 1 | Title |
| 2 | Executive summary and the decision requested |
| 3 | Inputs and assumptions |
| 4 | Link budget |
| 5 | Frequency reuse and SIR |
| 6 | Comparison table for N = 3, 7, 9 |
| 7 | SIR check and possible fixes |
| 8 | 7×7 cell map |
| 9 | Frequency allocation |
| 10 | Effect of subscriber density |
| 11 | Effect of the environment |
| 12 | The software tool |
| 13 | Recommendations |

Charts are native PowerPoint charts, so they can be edited. Speaker notes are included on each slide.

To rebuild it after changing parameters:

```bash
python generer_resultats.py
cd presentation && npm install && node build_presentation.js
```

---

## 14. Limitations and possible improvements

- **Capacity model.** "Active users ≤ channels" is a rough approximation. A real design would use **Erlang B** with a target blocking rate (for example 2 %).
- **Propagation model.** Log-distance with a single exponent ignores terrain, buildings and fading. A calibrated **Okumura-Hata** or COST-231 model would be more realistic.
- **Interference.** Only the first ring of 6 interferers is counted, all assumed to be exactly at distance D. Adding the second ring would lower the SIR slightly.
- **Channels.** The 124 ARFCNs are treated as channels. The note on 8 timeslots per carrier is mentioned in the analysis but not built into the main calculation.
- **Map.** Cells have fictional GPS coordinates, but the map is not drawn over a real background map (that would need an extra library and online map tiles).

---

## 15. Quick start

```bash
pip install matplotlib numpy
python front_end.py                     # interactive tool
python generer_resultats.py             # all figures and resultats.json into sorties/
python -m unittest -v test_back_end     # run the tests
```
