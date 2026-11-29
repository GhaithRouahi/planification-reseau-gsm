"""
generer_resultats.py — Génère sans interface tous les livrables numériques :

  sorties/plan_cellulaire_N{3,7,9}.png   plans 7×7 légendés
  sorties/allocation_N{3,7,9}.csv        groupe, canaux et coordonnées GPS fictives de chaque cellule
  sorties/tableau_comparatif.csv         tableau N = 3, 7, 9 (R, D, SIR, canaux, abonnés)
  sorties/comparaison_motifs.png         SIR et canaux / cellule par motif
  sorties/impact_densite.png             actifs vs canaux selon la densité
  sorties/resultats.json                 toutes les valeurs (utilisées par la présentation)

Lancement :  python generer_resultats.py [params.json]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
from matplotlib.figure import Figure

import back_end as be
import visualisation as vz

DOSSIER = Path(__file__).resolve().parent
SORTIES = DOSSIER / "sorties"


def main(chemin_params: Path) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    SORTIES.mkdir(exist_ok=True)
    params = be.charger_params(chemin_params)
    sortie = {"params": params, "motifs": {}, "environnements": {}, "allocation": {}}
    for a in be.calculer(params).avertissements:
        print(f"⚠ AVERTISSEMENT : {a}\n")

    for N in (3, 7, 9):
        p = dict(params, N=N)
        res, alloc, grille = be.planifier(p)
        fig = Figure(figsize=(13, 8), dpi=150)
        vz.tracer_plan(fig, p, res, alloc, grille)
        fig.savefig(SORTIES / f"plan_cellulaire_N{N}.png", bbox_inches="tight", facecolor="white")
        be.exporter_allocation_csv(grille, SORTIES / f"allocation_N{N}.csv")
        d = res.as_dict()
        d["distance_min_cocanal_grille_km"] = be.distance_min_cocanal(grille)
        sortie["motifs"][str(N)] = d
        sortie["allocation"][str(N)] = {str(g): c for g, c in alloc.items()}
        print(f"N={N}: R={res.R_km:.3f} km  D={res.D_km:.3f} km  SIR={res.SIR_dB:.2f} dB  "
              f"canaux={res.canaux_par_cellule:.2f}  abonnés={res.Abonnes_cellule:.0f}  "
              f"{'OK' if res.SIR_ok else 'KO'}")

    # Tableau comparatif exigé pour le rapport (N = 3, 7, 9)
    be.exporter_comparatif_csv(be.comparer_motifs(params, (3, 7, 9)), SORTIES / "tableau_comparatif.csv")

    # Comparaison élargie des motifs
    cmp = be.comparer_motifs(params, (3, 4, 7, 9, 12))
    sortie["comparaison_motifs"] = [r.as_dict() for r in cmp]
    fig = Figure(figsize=(11, 4.2), dpi=150)
    vz.tracer_comparaison_motifs(fig, cmp, params["SIR_min_dB"])
    fig.savefig(SORTIES / "comparaison_motifs.png", bbox_inches="tight", facecolor="white")

    # Environnements
    for nom, r in be.comparer_environnements(params).items():
        sortie["environnements"][nom] = dict(r.as_dict(), n=be.ENVIRONNEMENTS[nom])
        print(f"{nom:<11} n={be.ENVIRONNEMENTS[nom]}  R={r.R_km:.2f} km  sites={r.nb_sites_zone}  "
              f"SIR(N={r.N})={r.SIR_dB:.2f} dB  N_min={r.N_min}")

    # Densité
    res9 = be.calculer(params)
    fig = Figure(figsize=(9, 4.2), dpi=150)
    vz.tracer_densite(fig, params, res9)
    fig.savefig(SORTIES / "impact_densite.png", bbox_inches="tight", facecolor="white")
    sortie["densites"] = [
        {"Dst_ab": d, "actifs": d * res9.Surface_cellule_km2 * params["T_act"]}
        for d in (1, 5, 10, 20, 40)
    ]

    with open(SORTIES / "resultats.json", "w", encoding="utf-8") as f:
        json.dump(sortie, f, indent=2, ensure_ascii=False)
    print(f"\nFichiers écrits dans {SORTIES}")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else DOSSIER / "params.json")
