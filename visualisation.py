"""
visualisation.py — Tracés matplotlib (plan cellulaire, comparaisons).

Utilisé à la fois par l'interface (front_end.py) et par le script de
génération des figures (generer_resultats.py).
"""
from __future__ import annotations

import math
import textwrap

import matplotlib
import matplotlib.ticker
from matplotlib.figure import Figure
from matplotlib.patches import RegularPolygon, FancyArrowPatch

import back_end as be

# Palette catégorielle (ordre fixe). Au-delà de 8 groupes, quatre teintes
# supplémentaires ; l'identité est de toute façon portée par l'étiquette « Gk ».
PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17",
           "#6a4ce2", "#ec4647", "#8c6d46", "#5f7d8c", "#a3a300", "#b05cc4"]
TEXTE = "#191919"
TEXTE_2 = "#666666"
GRILLE = "#e5e5e5"


def couleur_groupe(g: int) -> str:
    return PALETTE[(g - 1) % len(PALETTE)]


def _resume_canaux(canaux: list[int]) -> str:
    """Compacte une liste de canaux : 1-14 si contigus, sinon liste explicite."""
    if not canaux:
        return "—"
    if canaux == list(range(canaux[0], canaux[-1] + 1)):
        return f"{canaux[0]}–{canaux[-1]}"
    return ", ".join(map(str, canaux))


def tracer_plan(fig: Figure, params: dict, res: be.Resultats,
                alloc: dict[int, list[int]], cellules: list[be.Cellule]) -> None:
    """Dessine le plan cellulaire hexagonal + légende groupes/canaux dans fig."""
    fig.clear()
    gs = fig.add_gridspec(1, 2, width_ratios=[2.15, 1], wspace=0.2)
    ax = fig.add_subplot(gs[0, 0])
    axl = fig.add_subplot(gs[0, 1])
    R = res.R_km

    for c in cellules:
        coul = couleur_groupe(c.groupe)
        ax.add_patch(RegularPolygon((c.x_km, c.y_km), numVertices=6, radius=R,
                                    orientation=0, facecolor=coul, alpha=0.55,
                                    edgecolor="white", linewidth=1.6))
        ax.text(c.x_km, c.y_km + 0.18 * R, f"G{c.groupe}", ha="center", va="center",
                fontsize=10, fontweight="bold", color=TEXTE)
        ax.text(c.x_km, c.y_km - 0.30 * R, f"#{c.id} · {len(c.canaux)} can.",
                ha="center", va="center", fontsize=6.5, color=TEXTE)

    # Flèche D entre la cellule centrale et son co-canal le plus proche
    centre = min(cellules, key=lambda c: math.hypot(c.x_km, c.y_km))
    cocanaux = [c for c in cellules if c.groupe == centre.groupe and c.id != centre.id]
    if cocanaux:
        cible = min(cocanaux, key=lambda c: math.hypot(c.x_km - centre.x_km, c.y_km - centre.y_km))
        ax.add_patch(FancyArrowPatch((centre.x_km, centre.y_km), (cible.x_km, cible.y_km),
                                     arrowstyle="<|-|>", mutation_scale=12,
                                     color=TEXTE, linewidth=1.6, zorder=5))
        mx, my = (centre.x_km + cible.x_km) / 2, (centre.y_km + cible.y_km) / 2
        ax.text(mx, my, f" D = {res.D_km:.1f} km ", ha="center", va="center", fontsize=8.5,
                color=TEXTE, zorder=6,
                bbox=dict(boxstyle="round,pad=0.25", fc="white", ec=TEXTE, lw=0.8))

    xs = [c.x_km for c in cellules]
    ys = [c.y_km for c in cellules]
    ax.set_xlim(min(xs) - 1.2 * R, max(xs) + 1.2 * R)
    ax.set_ylim(min(ys) - 1.3 * R, max(ys) + 1.3 * R)
    ax.set_aspect("equal")
    ax.set_xlabel("x (km)", color=TEXTE_2, fontsize=9)
    ax.set_ylabel("y (km)", color=TEXTE_2, fontsize=9)
    ax.tick_params(colors=TEXTE_2, labelsize=8)
    for s in ax.spines.values():
        s.set_color(GRILLE)

    # Axes secondaires : coordonnées GPS fictives (projection équirectangulaire locale)
    lat0 = float(params.get("lat0_deg", be.PARAMS_DEFAUT["lat0_deg"]))
    lon0 = float(params.get("lon0_deg", be.PARAMS_DEFAUT["lon0_deg"]))
    k_lon = be.KM_PAR_DEGRE_LAT * math.cos(math.radians(lat0))
    k_lat = be.KM_PAR_DEGRE_LAT
    ax_lon = ax.secondary_xaxis("top", functions=(lambda x: lon0 + x / k_lon, lambda l: (l - lon0) * k_lon))
    ax_lat = ax.secondary_yaxis("right", functions=(lambda y: lat0 + y / k_lat, lambda l: (l - lat0) * k_lat))
    ax_lon.set_xlabel("longitude (°, fictive)", color=TEXTE_2, fontsize=8)
    ax_lat.set_ylabel("latitude (°, fictive)", color=TEXTE_2, fontsize=8)
    for a in (ax_lon, ax_lat):
        a.tick_params(colors=TEXTE_2, labelsize=7)
        a.xaxis.set_major_formatter(matplotlib.ticker.FormatStrFormatter("%.2f"))
        a.yaxis.set_major_formatter(matplotlib.ticker.FormatStrFormatter("%.2f"))
        for s in a.spines.values():
            s.set_color(GRILLE)

    statut = "SIR respecté" if res.SIR_ok else "SIR NON respecté"
    nl = params.get("grille_lignes", 7)
    nc = params.get("grille_colonnes", 7)
    ax.set_title(f"Plan cellulaire {nl}×{nc} — motif N = {res.N} (i={res.i}, j={res.j})\n"
                 f"R = {R:.2f} km · D = {res.D_km:.1f} km · SIR = {res.SIR_dB:.2f} dB "
                 f"(seuil {res.SIR_min_dB:.0f} dB : {statut})",
                 fontsize=10.5, color=TEXTE, loc="left", pad=30)

    # Légende : groupe -> canaux
    axl.axis("off")
    strat = "entrelacée (round-robin)" if params.get("allocation") == "entrelacee" else "contiguë"
    axl.text(0, 1.0, f"Groupes de fréquences\nNf = {params['Nf']} canaux · allocation {strat}",
             fontsize=9, fontweight="bold", color=TEXTE, va="top", transform=axl.transAxes)
    y = 0.90
    pas = min(0.085, 0.86 / max(1, res.N))
    largeur = 46
    for g in range(1, res.N + 1):
        axl.add_patch(matplotlib.patches.Rectangle((0, y - 0.022), 0.06, 0.03, transform=axl.transAxes,
                                                   facecolor=couleur_groupe(g), alpha=0.8, edgecolor="none"))
        txt = f"G{g} ({len(alloc[g])}) : " + _resume_canaux(alloc[g])
        lignes = textwrap.wrap(txt, largeur)[:3]
        if len(textwrap.wrap(txt, largeur)) > 3:
            lignes[-1] = lignes[-1][: largeur - 1] + "…"
        axl.text(0.085, y, "\n".join(lignes), fontsize=6.8 if res.N > 7 else 7.5, color=TEXTE,
                 va="top", transform=axl.transAxes, linespacing=1.15)
        y -= pas


def tracer_comparaison_motifs(fig: Figure, resultats: list[be.Resultats], sir_min: float) -> None:
    """SIR obtenu par motif vs seuil, et canaux/cellule par motif (deux graphes, un axe chacun)."""
    fig.clear()
    ax1, ax2 = fig.subplots(1, 2)
    labels = [f"N={r.N}" for r in resultats]
    sirs = [r.SIR_dB for r in resultats]
    coul = ["#008a17" if r.SIR_ok else "#ec4647" for r in resultats]
    ax1.bar(labels, sirs, color=coul, width=0.6)
    ax1.axhline(sir_min, color=TEXTE, linestyle="--", linewidth=1.2)
    ax1.text(-0.45, sir_min + 0.4, f"seuil {sir_min:.0f} dB", ha="left", fontsize=8, color=TEXTE)
    for k, v in enumerate(sirs):
        ax1.text(k, v + 0.3, f"{v:.1f}", ha="center", fontsize=8, color=TEXTE)
    ax1.set_title("SIR obtenu (dB) — vert : conforme", fontsize=10, color=TEXTE, loc="left")

    can = [r.canaux_par_cellule for r in resultats]
    ax2.bar(labels, can, color="#257de0", width=0.6)
    for k, v in enumerate(can):
        ax2.text(k, v + 0.6, f"{v:.1f}", ha="center", fontsize=8, color=TEXTE)
    ax2.set_title("Canaux par cellule (Nf / N)", fontsize=10, color=TEXTE, loc="left")
    for ax in (ax1, ax2):
        ax.spines[["top", "right"]].set_visible(False)
        ax.tick_params(colors=TEXTE_2, labelsize=8)
        ax.grid(axis="y", color=GRILLE)
        ax.set_axisbelow(True)
    fig.tight_layout()


def tracer_densite(fig: Figure, params: dict, res: be.Resultats) -> None:
    """Actifs simultanés par cellule en fonction de la densité d'abonnés."""
    fig.clear()
    ax = fig.add_subplot(111)
    dens = [d / 2 for d in range(0, 81)]   # 0 → 40 ab./km²
    actifs = [d * res.Surface_cellule_km2 * float(params["T_act"]) for d in dens]
    ax.plot(dens, actifs, color="#257de0", linewidth=2, label="Actifs simultanés / cellule")
    ax.axhline(res.canaux_min, color="#ec4647", linestyle="--", linewidth=1.5,
               label=f"Canaux disponibles ({res.canaux_min})")
    ax.set_xlabel("Densité d'abonnés (ab./km²)", color=TEXTE_2)
    ax.set_ylabel("Utilisateurs / canaux", color=TEXTE_2)
    ax.set_title(f"Impact de la densité (N = {res.N}, R = {res.R_km:.2f} km)", loc="left", color=TEXTE)
    ax.legend(frameon=False, fontsize=8)
    ax.grid(color=GRILLE)
    ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
