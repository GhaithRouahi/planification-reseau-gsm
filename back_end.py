"""
back_end.py — Cœur de calcul de l'outil de planification radio GSM.

Contient :
  * lecture / validation / sauvegarde des paramètres (params.json) ;
  * bilan de liaison (MAPL), modèle log-distance, rayon de cellule R ;
  * distance de réutilisation D, SIR (1er anneau, 6 interféreurs) ;
  * capacité : canaux / cellule, surface, abonnés, utilisateurs actifs ;
  * génération d'une grille hexagonale et affectation des groupes de fréquences
    selon le motif N = i² + i·j + j² ;
  * allocation des Nf canaux aux N groupes (contiguë ou entrelacée) ;
  * fonctions de comparaison (plusieurs N, plusieurs environnements).

Aucune dépendance graphique ici : le module est testable seul.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, field, asdict
from pathlib import Path

# --------------------------------------------------------------------------- #
# Constantes et paramètres
# --------------------------------------------------------------------------- #
G_ANT_DEFAUT_DB = 2.0          # gain forfaitaire émission + réception (§3)
NB_INTERFERENTS = 6            # 1er anneau de cellules co-canal (§4.3)
C_LUMIERE = 299_792_458.0      # m/s

# Exposants typiques du modèle log-distance par environnement
ENVIRONNEMENTS = {
    "urbain": 3.5,
    "sub-urbain": 3.0,
    "rural": 2.7,
}

PARAMS_DEFAUT = {
    "P_BTS_dBm": 43,
    "P_MS_dBm": 23,
    "P_sens_dBm": -100,
    "Nf": 124,
    "f_port_MHz": 900,
    "N": 9,
    "SIR_min_dB": 17,
    "Dst_ab": 20,
    "T_act": 0.10,
    "Pathloss_exp": 3.5,
    "d0_km": 1,
    "G_ant_dB": G_ANT_DEFAUT_DB,
    "PL_d0_dB": None,           # None -> calculé en espace libre à d0
    "allocation": "entrelacee",  # "contigue" | "entrelacee"
    "grille_lignes": 7,
    "grille_colonnes": 7,
    "Surface_zone_km2": 1000,
    "lat0_deg": 36.8000,         # point de référence GPS fictif (centre de la grille)
    "lon0_deg": 10.1800,
}

CLES_ENTIERES = ["Nf", "N", "grille_lignes", "grille_colonnes"]
KM_PAR_DEGRE_LAT = 111.32        # approximation sphérique

CLES_OBLIGATOIRES = [
    "P_BTS_dBm", "P_MS_dBm", "P_sens_dBm", "Nf", "f_port_MHz", "N",
    "SIR_min_dB", "Dst_ab", "T_act", "Pathloss_exp", "d0_km",
]


def charger_params(chemin: str | Path = "params.json") -> dict:
    """Lit params.json et complète les clés optionnelles par les valeurs par défaut."""
    with open(chemin, "r", encoding="utf-8") as f:
        lus = json.load(f)
    params = dict(PARAMS_DEFAUT)
    params.update(lus)
    valider_params(params)
    return params


def sauvegarder_params(params: dict, chemin: str | Path = "params.json") -> None:
    valider_params(params)
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(params, f, indent=2, ensure_ascii=False)
        f.write("\n")


def valider_params(p: dict) -> None:
    """Lève ValueError si un paramètre est absent ou incohérent."""
    manquants = [k for k in CLES_OBLIGATOIRES if p.get(k) is None]
    if manquants:
        raise ValueError(f"Paramètres manquants : {', '.join(manquants)}")
    for k in CLES_ENTIERES:
        v = p.get(k)
        if v is None:
            continue
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not float(v).is_integer():
            raise ValueError(f"{k} doit être un nombre entier (reçu : {v!r})")
    if int(p["Nf"]) <= 0:
        raise ValueError("Nf doit être > 0")
    if trouver_ij(int(p["N"])) is None:
        raise ValueError(f"N = {p['N']} n'est pas de la forme i² + i·j + j²")
    if int(p["N"]) > int(p["Nf"]):
        raise ValueError("N ne peut pas dépasser Nf (groupes vides)")
    if not 0 <= float(p["T_act"]) <= 1:
        raise ValueError("T_act doit être compris entre 0 et 1")
    if float(p["Pathloss_exp"]) <= 0:
        raise ValueError("Pathloss_exp doit être > 0")
    if float(p["d0_km"]) <= 0 or float(p["f_port_MHz"]) <= 0:
        raise ValueError("d0_km et f_port_MHz doivent être > 0")
    if float(p["Dst_ab"]) < 0:
        raise ValueError("Dst_ab doit être ≥ 0")
    if p.get("allocation", "entrelacee") not in ("contigue", "entrelacee"):
        raise ValueError("allocation doit valoir 'contigue' ou 'entrelacee'")
    if int(p.get("grille_lignes", 7)) < 1 or int(p.get("grille_colonnes", 7)) < 1:
        raise ValueError("La grille doit avoir au moins 1 ligne et 1 colonne")
    lat0, lon0 = p.get("lat0_deg", 0.0), p.get("lon0_deg", 0.0)
    if lat0 is not None and not -85 <= float(lat0) <= 85:
        raise ValueError("lat0_deg doit être compris entre -85 et 85")
    if lon0 is not None and not -180 <= float(lon0) <= 180:
        raise ValueError("lon0_deg doit être compris entre -180 et 180")


# --------------------------------------------------------------------------- #
# 4.1 Bilan de liaison et rayon de cellule
# --------------------------------------------------------------------------- #
def puissance_tx(p_bts_dbm: float, p_ms_dbm: float) -> float:
    """Sens le plus défavorable : min des deux puissances d'émission."""
    return min(p_bts_dbm, p_ms_dbm)


def mapl(p_tx_dbm: float, p_sens_dbm: float, g_ant_db: float = G_ANT_DEFAUT_DB) -> float:
    """MAPL (dB) = P_TX − P_sens + G_ant."""
    return p_tx_dbm - p_sens_dbm + g_ant_db


def fspl_db(d_km: float, f_mhz: float) -> float:
    """Affaiblissement en espace libre (Friis) : 20log10(4πd/λ)."""
    d_m = d_km * 1000.0
    lam = C_LUMIERE / (f_mhz * 1e6)
    return 20.0 * math.log10(4.0 * math.pi * d_m / lam)


def pathloss(d_km: float, pl_d0_db: float, n: float, d0_km: float) -> float:
    """PL(d) = PL(d0) + 10·n·log10(d/d0)."""
    return pl_d0_db + 10.0 * n * math.log10(d_km / d0_km)


def rayon_cellule(mapl_db: float, pl_d0_db: float, n: float, d0_km: float) -> float:
    """R = d0 · 10^((MAPL − PL(d0)) / (10·n))."""
    return d0_km * 10.0 ** ((mapl_db - pl_d0_db) / (10.0 * n))


# --------------------------------------------------------------------------- #
# 4.2 Motif cellulaire et distance de réutilisation
# --------------------------------------------------------------------------- #
def trouver_ij(N: int) -> tuple[int, int] | None:
    """Renvoie (i, j) avec i ≥ j ≥ 0 tels que N = i² + i·j + j², ou None."""
    if N < 1:
        return None
    for i in range(0, int(math.isqrt(N)) + 1):
        for j in range(0, i + 1):
            if i * i + i * j + j * j == N:
                return i, j
    return None


def motifs_valides(n_max: int = 30) -> list[int]:
    return [n for n in range(1, n_max + 1) if trouver_ij(n) is not None]


def rapport_reutilisation(N: int) -> float:
    """q = D/R = √(3N)."""
    return math.sqrt(3.0 * N)


def distance_reutilisation(R_km: float, N: int) -> float:
    return R_km * rapport_reutilisation(N)


# --------------------------------------------------------------------------- #
# 4.3 Rapport signal sur interférence
# --------------------------------------------------------------------------- #
def sir_lineaire(N: int, n: float, nb_interf: int = NB_INTERFERENTS) -> float:
    return (rapport_reutilisation(N) ** n) / nb_interf


def sir_db(N: int, n: float, nb_interf: int = NB_INTERFERENTS) -> float:
    """S/I (dB) = 10·n·log10(D/R) − 10·log10(6)."""
    return 10.0 * n * math.log10(rapport_reutilisation(N)) - 10.0 * math.log10(nb_interf)


def N_minimal(sir_min_db: float, n: float, n_max: int = 50) -> int | None:
    """Plus petit motif valide respectant SIR ≥ SIR_min."""
    for N in motifs_valides(n_max):
        if sir_db(N, n) >= sir_min_db - 1e-9:
            return N
    return None


# --------------------------------------------------------------------------- #
# 4.4 Capacité
# --------------------------------------------------------------------------- #
def surface_hexagone(R_km: float) -> float:
    """Surface = (3√3 / 2) · R²."""
    return 1.5 * math.sqrt(3.0) * R_km ** 2


def rayon_capacite(canaux: float, dst_ab: float, t_act: float) -> float:
    """Rayon maximal tel que les actifs simultanés ne dépassent pas les canaux."""
    if dst_ab * t_act <= 0:
        return math.inf
    return math.sqrt(canaux / (dst_ab * t_act * 1.5 * math.sqrt(3.0)))


# --------------------------------------------------------------------------- #
# 4.5 Allocation des fréquences
# --------------------------------------------------------------------------- #
def allouer_canaux(Nf: int, N: int, strategie: str = "entrelacee") -> dict[int, list[int]]:
    """Répartit les canaux 1..Nf sur les groupes 1..N.

    Les Nf mod N canaux en surplus vont aux premiers groupes (aucun canal perdu).
    """
    if N <= 0:
        raise ValueError("N doit être > 0")
    groupes: dict[int, list[int]] = {g: [] for g in range(1, N + 1)}
    if strategie == "entrelacee":
        for c in range(1, Nf + 1):
            groupes[(c - 1) % N + 1].append(c)
    elif strategie == "contigue":
        base, reste = divmod(Nf, N)
        c = 1
        for g in range(1, N + 1):
            taille = base + (1 if g <= reste else 0)
            groupes[g] = list(range(c, c + taille))
            c += taille
    else:
        raise ValueError(f"Stratégie inconnue : {strategie}")
    return groupes


# --------------------------------------------------------------------------- #
# Grille hexagonale et affectation des groupes
# --------------------------------------------------------------------------- #
@dataclass
class Cellule:
    id: int
    ligne: int
    colonne: int
    q: int                  # coordonnée axiale
    r: int                  # coordonnée axiale
    x_km: float
    y_km: float
    groupe: int
    canaux: list[int] = field(default_factory=list)
    lat_deg: float = 0.0    # coordonnées GPS fictives
    lon_deg: float = 0.0


def km_vers_gps(x_km: float, y_km: float, lat0: float, lon0: float) -> tuple[float, float]:
    """Projection équirectangulaire locale : décalage (x est, y nord) en km -> (lat, lon)."""
    lat = lat0 + y_km / KM_PAR_DEGRE_LAT
    lon = lon0 + x_km / (KM_PAR_DEGRE_LAT * math.cos(math.radians(lat0)))
    return lat, lon


def gps_vers_km(lat: float, lon: float, lat0: float, lon0: float) -> tuple[float, float]:
    """Inverse de km_vers_gps."""
    return ((lon - lon0) * KM_PAR_DEGRE_LAT * math.cos(math.radians(lat0)),
            (lat - lat0) * KM_PAR_DEGRE_LAT)


def offset_vers_axial(ligne: int, col: int) -> tuple[int, int]:
    """Disposition « odd-r » (lignes impaires décalées) -> axial (q, r)."""
    q = col - (ligne - (ligne & 1)) // 2
    return q, ligne


def axial_vers_xy(q: int, r: int, R_km: float) -> tuple[float, float]:
    """Hexagones « pointe en haut » de rayon R (centre à centre = R√3)."""
    x = R_km * math.sqrt(3.0) * (q + r / 2.0)
    y = R_km * 1.5 * r
    return x, y


class AffecteurMotif:
    """Affecte à chaque cellule (q, r) un groupe 1..N selon le motif (i, j).

    Les cellules co-canal forment le réseau engendré par v1 = (i, j) et
    v2 = rotation de 60° de v1 = (−j, i + j). Deux cellules sont dans le même
    groupe si et seulement si leur différence appartient à ce réseau : la
    distance entre deux co-canaux est donc au minimum D = R·√(3N).
    """

    def __init__(self, N: int):
        ij = trouver_ij(N)
        if ij is None:
            raise ValueError(f"Motif N = {N} invalide")
        self.N = N
        self.i, self.j = ij
        self._classes: dict[tuple[int, int], int] = {}
        # Numérotation : on parcourt les cellules par distance croissante à
        # l'origine, ainsi le cluster central reçoit les groupes 1..N.
        candidats = [(q, r) for q in range(-N - 2, N + 3) for r in range(-N - 2, N + 3)]
        candidats.sort(key=lambda c: (self._dist_hex(*c), math.atan2(c[1], c[0] + c[1] / 2)))
        for q, r in candidats:
            rep = self._representant(q, r)
            if rep not in self._classes:
                self._classes[rep] = len(self._classes) + 1
            if len(self._classes) == N:
                break
        assert len(self._classes) == N

    @staticmethod
    def _dist_hex(q: int, r: int) -> int:
        return (abs(q) + abs(r) + abs(q + r)) // 2

    def _representant(self, q: int, r: int) -> tuple[int, int]:
        i, j, N = self.i, self.j, self.N
        # Coordonnées dans la base (v1, v2) : inverse de [[i, -j], [j, i+j]] (det = N)
        m = ((i + j) * q + j * r) / N
        n = (-j * q + i * r) / N
        fm, fn = math.floor(m + 1e-9), math.floor(n + 1e-9)
        return q - fm * i + fn * j, r - fm * j - fn * (i + j)

    def groupe(self, q: int, r: int) -> int:
        return self._classes[self._representant(q, r)]


def generer_grille(lignes: int, colonnes: int, R_km: float, N: int,
                   allocation: dict[int, list[int]],
                   lat0: float = PARAMS_DEFAUT["lat0_deg"],
                   lon0: float = PARAMS_DEFAUT["lon0_deg"]) -> list[Cellule]:
    """Génère une grille lignes×colonnes centrée en (lat0, lon0), avec groupe et canaux par cellule."""
    aff = AffecteurMotif(N)
    l0, c0 = lignes // 2, colonnes // 2
    q0, r0 = offset_vers_axial(l0, c0)
    cellules = []
    for l in range(lignes):
        for c in range(colonnes):
            q, r = offset_vers_axial(l, c)
            q, r = q - q0, r - r0            # cellule centrale en (0, 0)
            x, y = axial_vers_xy(q, r, R_km)
            g = aff.groupe(q, r)
            lat, lon = km_vers_gps(x, y, lat0, lon0)
            cellules.append(Cellule(len(cellules) + 1, l, c, q, r, x, y, g, list(allocation[g]), lat, lon))
    return cellules


def distance_min_cocanal(cellules: list[Cellule]) -> float:
    """Plus petite distance entre deux cellules du même groupe (vérification de D)."""
    dmin = math.inf
    for a in range(len(cellules)):
        for b in range(a + 1, len(cellules)):
            ca, cb = cellules[a], cellules[b]
            if ca.groupe == cb.groupe:
                dmin = min(dmin, math.hypot(ca.x_km - cb.x_km, ca.y_km - cb.y_km))
    return dmin


# --------------------------------------------------------------------------- #
# Calcul complet
# --------------------------------------------------------------------------- #
@dataclass
class Resultats:
    N: int
    i: int
    j: int
    P_TX_dBm: float
    G_ant_dB: float
    MAPL_dB: float
    PL_d0_dB: float
    PL_d0_source: str
    R_km: float
    D_km: float
    q_DR: float
    SIR_lin: float
    SIR_dB: float
    SIR_min_dB: float
    SIR_ok: bool
    marge_SIR_dB: float
    N_min: int | None
    canaux_par_cellule: float
    canaux_min: int
    canaux_max: int
    Surface_cellule_km2: float
    Abonnes_cellule: float
    Actifs_cellule: float
    taux_satisfaction: float
    capacite_ok: bool
    R_capacite_km: float
    densite_max_ab_km2: float
    nb_sites_zone: int
    nb_clusters_zone: float
    avertissements: list[str] = field(default_factory=list)

    def as_dict(self) -> dict:
        return asdict(self)


def calculer(params: dict, N: int | None = None, n: float | None = None) -> Resultats:
    """Exécute toute la chaîne de calcul. N et n peuvent être forcés (comparaisons)."""
    p = dict(PARAMS_DEFAUT)
    p.update(params)
    N = int(p["N"] if N is None else N)
    n = float(p["Pathloss_exp"] if n is None else n)
    i, j = trouver_ij(N) or (0, 0)

    g_ant = float(p.get("G_ant_dB", G_ANT_DEFAUT_DB))
    p_tx = puissance_tx(float(p["P_BTS_dBm"]), float(p["P_MS_dBm"]))
    m = mapl(p_tx, float(p["P_sens_dBm"]), g_ant)
    d0 = float(p["d0_km"])
    if p.get("PL_d0_dB") is None:
        pl0, source = fspl_db(d0, float(p["f_port_MHz"])), "espace libre (Friis)"
    else:
        pl0, source = float(p["PL_d0_dB"]), "paramètre fixé"
    R = rayon_cellule(m, pl0, n, d0)
    D = distance_reutilisation(R, N)
    s_db = sir_db(N, n)
    sir_min = float(p["SIR_min_dB"])

    Nf = int(p["Nf"])
    can = Nf / N
    surf = surface_hexagone(R)
    ab = surf * float(p["Dst_ab"])
    act = ab * float(p["T_act"])
    can_min = Nf // N
    t_act = float(p["T_act"])
    dens_max = can_min / (surf * t_act) if surf * t_act > 0 else math.inf
    zone = float(p.get("Surface_zone_km2", 1000))

    avert = []
    if m <= pl0:
        avert.append(
            f"MAPL ({m:.2f} dB) ≤ PL(d0) ({pl0:.2f} dB) : le bilan de liaison ne couvre même pas "
            f"la distance de référence d0 = {d0:g} km. R = {R:.3f} km est obtenu en extrapolant le "
            f"modèle log-distance en dessous de d0, hors de son domaine de validité.")

    return Resultats(
        N=N, i=i, j=j, P_TX_dBm=p_tx, G_ant_dB=g_ant, MAPL_dB=m,
        PL_d0_dB=pl0, PL_d0_source=source, R_km=R, D_km=D,
        q_DR=rapport_reutilisation(N), SIR_lin=sir_lineaire(N, n), SIR_dB=s_db,
        SIR_min_dB=sir_min, SIR_ok=s_db >= sir_min - 1e-9, marge_SIR_dB=s_db - sir_min,
        N_min=N_minimal(sir_min, n),
        canaux_par_cellule=can, canaux_min=can_min, canaux_max=math.ceil(can),
        Surface_cellule_km2=surf, Abonnes_cellule=ab, Actifs_cellule=act,
        taux_satisfaction=min(1.0, can_min / act) if act > 0 else 1.0,
        capacite_ok=act <= can_min,
        R_capacite_km=rayon_capacite(can_min, float(p["Dst_ab"]), t_act),
        densite_max_ab_km2=dens_max,
        nb_sites_zone=math.ceil(zone / surf),
        nb_clusters_zone=zone / (surf * N),
        avertissements=avert,
    )


def planifier(params: dict) -> tuple[Resultats, dict[int, list[int]], list[Cellule]]:
    """Calcul + allocation + grille : tout ce dont le front-end a besoin."""
    res = calculer(params)
    alloc = allouer_canaux(int(params["Nf"]), res.N, params.get("allocation", "entrelacee"))
    grille = generer_grille(int(params.get("grille_lignes", 7)),
                            int(params.get("grille_colonnes", 7)), res.R_km, res.N, alloc,
                            float(params.get("lat0_deg", PARAMS_DEFAUT["lat0_deg"])),
                            float(params.get("lon0_deg", PARAMS_DEFAUT["lon0_deg"])))
    return res, alloc, grille


def comparer_motifs(params: dict, motifs=(3, 4, 7, 9, 12)) -> list[Resultats]:
    return [calculer(params, N=N) for N in motifs]


def comparer_environnements(params: dict, envs: dict[str, float] = ENVIRONNEMENTS) -> dict[str, Resultats]:
    return {nom: calculer(params, n=n) for nom, n in envs.items()}


def exporter_allocation_csv(cellules: list[Cellule], chemin: str | Path) -> None:
    import csv
    with open(chemin, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["id", "ligne", "colonne", "q", "r", "x_km", "y_km", "lat_deg", "lon_deg",
                    "groupe", "nb_canaux", "canaux"])
        for c in cellules:
            w.writerow([c.id, c.ligne, c.colonne, c.q, c.r, f"{c.x_km:.3f}", f"{c.y_km:.3f}",
                        f"{c.lat_deg:.6f}", f"{c.lon_deg:.6f}",
                        c.groupe, len(c.canaux), " ".join(map(str, c.canaux))])


COLONNES_COMPARATIF = ["N", "i", "j", "R_km", "D_km", "SIR_dB", "SIR_min_dB", "SIR_ok",
                       "canaux_par_cellule", "canaux_min", "canaux_max",
                       "Abonnes_cellule", "Actifs_cellule"]


def exporter_comparatif_csv(resultats: list[Resultats], chemin: str | Path) -> None:
    """Tableau comparatif des motifs (une ligne par N), séparateur ';', décimales en point."""
    import csv
    with open(chemin, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(COLONNES_COMPARATIF)
        for r in resultats:
            d = r.as_dict()
            w.writerow([f"{d[k]:.2f}" if isinstance(d[k], float) else d[k] for k in COLONNES_COMPARATIF])


def resume_texte(res: Resultats, params: dict) -> str:
    """Résumé lisible des résultats (console / interface)."""
    ok = "RESPECTÉ" if res.SIR_ok else "NON RESPECTÉ"
    lignes = [
        f"Motif N = {res.N}  (i={res.i}, j={res.j})   —   n = {params['Pathloss_exp']}",
        "",
        "Bilan de liaison",
        f"  P_TX = min({params['P_BTS_dBm']}, {params['P_MS_dBm']}) = {res.P_TX_dBm:.1f} dBm",
        f"  MAPL = {res.P_TX_dBm:.1f} − ({params['P_sens_dBm']}) + {res.G_ant_dB:.1f} = {res.MAPL_dB:.2f} dB",
        f"  PL(d0={params['d0_km']} km) = {res.PL_d0_dB:.2f} dB  [{res.PL_d0_source}]",
        f"  Rayon de cellule R = {res.R_km:.3f} km",
        "",
        "Réutilisation / interférence",
        f"  D/R = √(3N) = {res.q_DR:.3f}   →   D = {res.D_km:.3f} km",
        f"  SIR = {res.SIR_dB:.2f} dB (linéaire {res.SIR_lin:.1f})   seuil {res.SIR_min_dB:.1f} dB → {ok}"
        f" (marge {res.marge_SIR_dB:+.2f} dB)",
        f"  Plus petit motif respectant le seuil : N = {res.N_min}",
        "",
        "Capacité",
        f"  Canaux / cellule = {params['Nf']}/{res.N} = {res.canaux_par_cellule:.2f}"
        f"  ({res.canaux_min} à {res.canaux_max} canaux selon le groupe)",
        f"  Surface cellule = {res.Surface_cellule_km2:.2f} km²",
        f"  Abonnés / cellule = {res.Abonnes_cellule:.0f}",
        f"  Actifs simultanés = {res.Actifs_cellule:.1f}  vs  {res.canaux_min} canaux"
        f"  → {'OK' if res.capacite_ok else 'SOUS-DIMENSIONNÉ'}",
        f"  Rayon max. côté capacité = {res.R_capacite_km:.3f} km ;"
        f" densité max. servie = {res.densite_max_ab_km2:.2f} ab./km²",
        f"  Sites pour {params.get('Surface_zone_km2', 1000)} km² : {res.nb_sites_zone}",
    ]
    for a in res.avertissements:
        lignes += ["", f"⚠ AVERTISSEMENT : {a}"]
    return "\n".join(lignes)


if __name__ == "__main__":
    import sys
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    prm = charger_params(Path(__file__).with_name("params.json"))
    r, a, g = planifier(prm)
    print(resume_texte(r, prm))
    print(f"\nDistance min. co-canal sur la grille : {distance_min_cocanal(g):.3f} km (D = {r.D_km:.3f} km)")
