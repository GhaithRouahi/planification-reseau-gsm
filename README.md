# Mini-projet 2 — Planification d'un réseau mobile GSM avec Python

## Structure

| Fichier | Rôle |
|---|---|
| `params.json` | Paramètres d'entrée (modifiables, sauvegardés par l'interface) |
| `back_end.py` | Cœur de calcul : MAPL, PL(d), R, D, SIR, capacité, grille hexagonale, allocation des canaux |
| `visualisation.py` | Tracés matplotlib (plan cellulaire légendé, comparaisons) |
| `front_end.py` | Interface graphique Tkinter |
| `generer_resultats.py` | Génère toutes les figures et `sorties/resultats.json` sans interface |
| `test_back_end.py` | Tests unitaires |
| `presentation/build_presentation.js` | Construit la présentation PowerPoint (rapport à la direction) à partir de `sorties/resultats.json` |
| `presentation/build_soutenance.js` | Construit la présentation de soutenance (`sorties/Soutenance_Planification_GSM.pptx`) ; les captures de l'interface sont dans `sorties/captures/` |
| `sorties/` | PNG, CSV d'allocation, `tableau_comparatif.csv`, JSON des résultats, présentation `.pptx` |

## Installation

```bash
pip install matplotlib numpy
```

## Utilisation

```bash
python front_end.py            # interface : saisie, calcul, plan, allocation, comparaisons, exports PNG/CSV
                               # (l'onglet « Comparaison des motifs » a son propre bouton d'export CSV)
python back_end.py             # résumé console avec params.json
python generer_resultats.py    # plans N = 3, 7, 9 + comparaisons -> sorties/
python -m unittest -v test_back_end
cd presentation && npm install && node build_presentation.js   # régénère la présentation
```

## Paramètres ajoutés (optionnels)

| Clé | Défaut | Rôle |
|---|---|---|
| `G_ant_dB` | 2 | Gain d'antennes forfaitaire |
| `PL_d0_dB` | `null` | PL(d0) fixé ; `null` = calculé en espace libre (Friis) à d0 |
| `allocation` | `entrelacee` | `contigue` ou `entrelacee` |
| `grille_lignes`, `grille_colonnes` | 7, 7 | Taille du plan |
| `Surface_zone_km2` | 1000 | Zone servant au calcul du nombre de sites |
| `lat0_deg`, `lon0_deg` | 36.8, 10.18 | Point de référence GPS **fictif** placé au centre de la grille |

Les champs `Nf`, `N`, `grille_lignes` et `grille_colonnes` doivent être des entiers : une valeur
comme `124.7` est refusée (dans `params.json` comme dans l'interface) au lieu d'être tronquée.

### Reproduire R ≈ 9,06 km (PL(d0) arrondi)

Par défaut, PL(d0) est calculé exactement en espace libre (91,53 dB), ce qui donne **R = 9,04 km**.
Les corrigés qui arrondissent PL(d0) à 91,5 dB trouvent **R ≈ 9,06 km**. Pour reproduire ce chiffre,
fixer la valeur dans `params.json` :

```json
"PL_d0_dB": 91.5
```

Remettre `null` pour revenir au calcul en espace libre. La différence (≈ 20 m) vient uniquement de l'arrondi.

### Avertissement MAPL ≤ PL(d0)

Si le bilan de liaison ne couvre même pas la distance de référence (MAPL ≤ PL(d0)), le calcul
continue mais affiche un avertissement : R < d0 est alors une extrapolation du modèle hors de son
domaine de validité. L'avertissement apparaît dans la console, dans le résumé et dans une boîte de
dialogue de l'interface.

## Coordonnées GPS fictives

Chaque cellule reçoit une latitude et une longitude, calculées par projection équirectangulaire locale
autour de (`lat0_deg`, `lon0_deg`) :

```
lat = lat0 + y_km / 111,32
lon = lon0 + x_km / (111,32 · cos(lat0))
```

Elles figurent dans les CSV d'allocation, dans l'onglet « Allocation par cellule » et en axes
secondaires (haut et droite) sur le plan PNG. Le point de référence est fictif et modifiable ; aucun fond
de carte réel n'est utilisé.

## Choix de modélisation

* **PL(d0)** : espace libre à d0 = 1 km et 900 MHz : 20·log10(4πd/λ) = 91,53 dB.
* **Affectation des groupes** : pour N = i² + i·j + j², les cellules co-canal forment le réseau engendré
  par les vecteurs axiaux v1 = (i, j) et v2 = (−j, i+j) (v1 tourné de 60°). Chaque cellule est ramenée à
  un représentant de ce réseau, ce qui donne exactement N groupes. La distance minimale entre deux cellules
  de même groupe vaut alors D = R·√(3N), ce que vérifient les tests sur la grille.
* **Allocation** : les Nf mod N canaux en surplus vont aux premiers groupes ; aucun canal n'est perdu.

## Résultats (paramètres d'exemple, n = 3,5)

| N | R (km) | D (km) | SIR (dB) | Canaux / cellule | Abonnés / cellule |
|---|---|---|---|---|---|
| 3 | 9,04 | 27,12 | 8,92 ✗ | 41,33 | 4 247 |
| 7 | 9,04 | 41,43 | 15,36 ✗ | 17,71 | 4 247 |
| 9 | 9,04 | 46,98 | 17,27 ✓ | 13,78 | 4 247 |
