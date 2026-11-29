"""
front_end.py — Interface graphique (Tkinter + matplotlib) de l'outil de
planification radio GSM.

Fonctions :
  * charger / modifier / sauvegarder params.json ;
  * calculer et afficher R, D, SIR, canaux et abonnés par cellule ;
  * afficher le plan hexagonal coloré par groupe de fréquences ;
  * consulter l'allocation canal par canal de chaque cellule ;
  * comparer les motifs N et les environnements ;
  * exporter le plan en PNG et l'allocation en CSV.

Lancement :  python front_end.py
"""
from __future__ import annotations

import tkinter as tk
from pathlib import Path
from tkinter import ttk, filedialog, messagebox

import matplotlib
matplotlib.use("TkAgg")
from matplotlib.backends.backend_tkagg import FigureCanvasTkAgg, NavigationToolbar2Tk
from matplotlib.figure import Figure

import back_end as be
import visualisation as vz

DOSSIER = Path(__file__).resolve().parent
FICHIER_PARAMS = DOSSIER / "params.json"

# (clé, libellé, type)
CHAMPS = [
    ("P_BTS_dBm", "Puissance BTS (dBm)", float),
    ("P_MS_dBm", "Puissance mobile (dBm)", float),
    ("P_sens_dBm", "Sensibilité récepteur (dBm)", float),
    ("G_ant_dB", "Gain antennes forfaitaire (dB)", float),
    ("Nf", "Nombre total de canaux Nf", int),
    ("f_port_MHz", "Fréquence porteuse (MHz)", float),
    ("SIR_min_dB", "SIR minimal (dB)", float),
    ("Dst_ab", "Densité d'abonnés (ab./km²)", float),
    ("T_act", "Taux d'activité (0–1)", float),
    ("Pathloss_exp", "Exposant de propagation n", float),
    ("d0_km", "Distance de référence d0 (km)", float),
    ("PL_d0_dB", "PL(d0) en dB (vide = espace libre)", float),
    ("grille_lignes", "Grille : lignes", int),
    ("grille_colonnes", "Grille : colonnes", int),
    ("Surface_zone_km2", "Surface de la zone (km²)", float),
    ("lat0_deg", "Latitude du centre (°, fictive)", float),
    ("lon0_deg", "Longitude du centre (°, fictive)", float),
]


class Application(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Planification radio GSM — RT5")
        self.geometry("1400x860")
        self.minsize(1100, 700)
        self.params = be.charger_params(FICHIER_PARAMS) if FICHIER_PARAMS.exists() else dict(be.PARAMS_DEFAUT)
        self.chemin_params = FICHIER_PARAMS
        self.vars: dict[str, tk.StringVar] = {}
        self.res = self.alloc = self.grille = None
        self._construire()
        self._remplir_formulaire()
        self.calculer()

    # ------------------------------------------------------------------ UI
    def _construire(self):
        style = ttk.Style(self)
        if "vista" in style.theme_names():
            style.theme_use("vista")

        gauche = ttk.Frame(self, padding=10)
        gauche.pack(side=tk.LEFT, fill=tk.Y)

        ttk.Label(gauche, text="Paramètres", font=("Segoe UI", 12, "bold")).pack(anchor="w")
        form = ttk.Frame(gauche)
        form.pack(fill=tk.X, pady=(6, 4))

        ligne = 0
        ttk.Label(form, text="Motif cellulaire N").grid(row=ligne, column=0, sticky="w", pady=2)
        self.var_N = tk.StringVar()
        ttk.Combobox(form, textvariable=self.var_N, width=10, state="readonly",
                     values=[str(n) for n in be.motifs_valides(28) if n > 1]).grid(row=ligne, column=1, sticky="ew")
        ligne += 1

        ttk.Label(form, text="Environnement").grid(row=ligne, column=0, sticky="w", pady=2)
        self.var_env = tk.StringVar(value="personnalisé")
        cb_env = ttk.Combobox(form, textvariable=self.var_env, width=10, state="readonly",
                              values=["personnalisé"] + list(be.ENVIRONNEMENTS))
        cb_env.grid(row=ligne, column=1, sticky="ew")
        cb_env.bind("<<ComboboxSelected>>", self._choisir_env)
        ligne += 1

        ttk.Label(form, text="Allocation des canaux").grid(row=ligne, column=0, sticky="w", pady=2)
        self.var_alloc = tk.StringVar()
        ttk.Combobox(form, textvariable=self.var_alloc, width=10, state="readonly",
                     values=["entrelacee", "contigue"]).grid(row=ligne, column=1, sticky="ew")
        ligne += 1

        for cle, lib, _ in CHAMPS:
            ttk.Label(form, text=lib).grid(row=ligne, column=0, sticky="w", pady=2)
            v = tk.StringVar()
            ttk.Entry(form, textvariable=v, width=12).grid(row=ligne, column=1, sticky="ew")
            self.vars[cle] = v
            ligne += 1
        form.columnconfigure(1, weight=1)

        boutons = [
            ("Calculer", self.calculer),
            ("Charger params.json…", self.charger),
            ("Sauvegarder params.json", self.sauvegarder),
            ("Exporter le plan (PNG)…", self.exporter_png),
            ("Exporter l'allocation (CSV)…", self.exporter_csv),
        ]
        for txt, cmd in boutons:
            ttk.Button(gauche, text=txt, command=cmd).pack(fill=tk.X, pady=2)
        self.statut = ttk.Label(gauche, text="", foreground="#666666", wraplength=300)
        self.statut.pack(anchor="w", pady=(8, 0))

        # Onglets
        self.onglets = ttk.Notebook(self)
        self.onglets.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=(0, 10), pady=10)

        # 1. Résultats + plan
        f1 = ttk.Frame(self.onglets)
        self.onglets.add(f1, text="Résultats et plan cellulaire")
        self.txt = tk.Text(f1, height=14, font=("Consolas", 10), wrap="none", relief="flat",
                           background="#fafafa")
        self.txt.pack(fill=tk.X, padx=4, pady=4)
        self.fig_plan = Figure(figsize=(10, 6), dpi=100)
        self.canvas_plan = FigureCanvasTkAgg(self.fig_plan, master=f1)
        NavigationToolbar2Tk(self.canvas_plan, f1).update()
        self.canvas_plan.get_tk_widget().pack(fill=tk.BOTH, expand=True)

        # 2. Allocation par cellule
        f2 = ttk.Frame(self.onglets)
        self.onglets.add(f2, text="Allocation par cellule")
        cols = ("id", "ligne", "colonne", "x", "y", "lat", "lon", "groupe", "nb", "canaux")
        self.arbre = ttk.Treeview(f2, columns=cols, show="headings")
        entetes = ["Cellule", "Ligne", "Col.", "x (km)", "y (km)", "Latitude (°)", "Longitude (°)",
                   "Groupe", "Nb can.", "Canaux assignés"]
        largeurs = [60, 50, 50, 70, 70, 90, 90, 60, 60, 560]
        for c, e, w in zip(cols, entetes, largeurs):
            self.arbre.heading(c, text=e)
            self.arbre.column(c, width=w, anchor="w" if c == "canaux" else "center", stretch=(c == "canaux"))
        sb = ttk.Scrollbar(f2, orient="vertical", command=self.arbre.yview)
        self.arbre.configure(yscrollcommand=sb.set)
        self.arbre.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        sb.pack(side=tk.LEFT, fill=tk.Y)

        # 3. Comparaison des motifs
        f3 = ttk.Frame(self.onglets)
        self.onglets.add(f3, text="Comparaison des motifs")
        cols3 = ("N", "R", "D", "SIR", "ok", "can", "ab", "act")
        self.arbre_cmp = ttk.Treeview(f3, columns=cols3, show="headings", height=6)
        for c, e in zip(cols3, ["Motif N", "R (km)", "D (km)", "SIR (dB)", "SIR ≥ seuil",
                                "Canaux / cellule", "Abonnés / cellule", "Actifs / cellule"]):
            self.arbre_cmp.heading(c, text=e)
            self.arbre_cmp.column(c, width=120, anchor="center")
        self.arbre_cmp.pack(fill=tk.X, padx=4, pady=4)
        ttk.Button(f3, text="Exporter le comparatif (CSV)…",
                   command=self.exporter_comparatif).pack(anchor="w", padx=4)
        self.cmp: list[be.Resultats] = []
        self.fig_cmp = Figure(figsize=(10, 4), dpi=100)
        self.canvas_cmp = FigureCanvasTkAgg(self.fig_cmp, master=f3)
        self.canvas_cmp.get_tk_widget().pack(fill=tk.BOTH, expand=True)

        # 4. Environnements
        f4 = ttk.Frame(self.onglets)
        self.onglets.add(f4, text="Environnements et densité")
        cols4 = ("env", "n", "R", "S", "sites", "SIR", "Nmin")
        self.arbre_env = ttk.Treeview(f4, columns=cols4, show="headings", height=4)
        for c, e in zip(cols4, ["Environnement", "Exposant n", "R (km)", "Surface cellule (km²)",
                                "Sites pour la zone", "SIR au motif N (dB)", "N minimal"]):
            self.arbre_env.heading(c, text=e)
            self.arbre_env.column(c, width=140, anchor="center")
        self.arbre_env.pack(fill=tk.X, padx=4, pady=4)
        self.fig_dens = Figure(figsize=(10, 4), dpi=100)
        self.canvas_dens = FigureCanvasTkAgg(self.fig_dens, master=f4)
        self.canvas_dens.get_tk_widget().pack(fill=tk.BOTH, expand=True)

    # ------------------------------------------------------------ données
    def _remplir_formulaire(self):
        p = self.params
        self.var_N.set(str(p["N"]))
        self.var_alloc.set(p.get("allocation", "entrelacee"))
        for cle, _, _ in CHAMPS:
            val = p.get(cle)
            self.vars[cle].set("" if val is None else str(val))
        env = [k for k, v in be.ENVIRONNEMENTS.items() if v == float(p["Pathloss_exp"])]
        self.var_env.set(env[0] if env else "personnalisé")

    def _lire_formulaire(self) -> dict:
        p = dict(self.params)
        p["N"] = int(self.var_N.get())
        p["allocation"] = self.var_alloc.get()
        for cle, lib, typ in CHAMPS:
            brut = self.vars[cle].get().strip().replace(",", ".")
            if brut == "":
                if cle == "PL_d0_dB":
                    p[cle] = None
                    continue
                raise ValueError(f"Champ vide : {lib}")
            try:
                val = float(brut)
            except ValueError:
                raise ValueError(f"Valeur invalide pour « {lib} » : {brut}") from None
            if typ is int:
                if not val.is_integer():
                    raise ValueError(f"« {lib} » doit être un nombre entier (saisi : {brut})")
                p[cle] = int(val)
            else:
                p[cle] = val
        be.valider_params(p)
        return p

    def _choisir_env(self, _evt=None):
        env = self.var_env.get()
        if env in be.ENVIRONNEMENTS:
            self.vars["Pathloss_exp"].set(str(be.ENVIRONNEMENTS[env]))
            self.calculer()

    # ------------------------------------------------------------ actions
    def calculer(self):
        try:
            self.params = self._lire_formulaire()
            self.res, self.alloc, self.grille = be.planifier(self.params)
        except Exception as e:  # noqa: BLE001
            messagebox.showerror("Paramètres invalides", str(e))
            return
        p, r = self.params, self.res

        self.txt.delete("1.0", tk.END)
        self.txt.insert(tk.END, be.resume_texte(r, p))
        dmin = be.distance_min_cocanal(self.grille)
        self.txt.insert(tk.END, f"\n  Vérification grille : distance min. entre co-canaux = {dmin:.2f} km (≥ D)")

        vz.tracer_plan(self.fig_plan, p, r, self.alloc, self.grille)
        self.canvas_plan.draw()

        self.arbre.delete(*self.arbre.get_children())
        for c in self.grille:
            self.arbre.insert("", tk.END, values=(c.id, c.ligne, c.colonne, f"{c.x_km:.2f}", f"{c.y_km:.2f}",
                                                  f"{c.lat_deg:.5f}", f"{c.lon_deg:.5f}",
                                                  f"G{c.groupe}", len(c.canaux), " ".join(map(str, c.canaux))))

        motifs = sorted({3, 4, 7, 9, 12, r.N})
        cmp = self.cmp = be.comparer_motifs(p, motifs)
        self.arbre_cmp.delete(*self.arbre_cmp.get_children())
        for x in cmp:
            self.arbre_cmp.insert("", tk.END, values=(x.N, f"{x.R_km:.2f}", f"{x.D_km:.2f}", f"{x.SIR_dB:.2f}",
                                                      "oui" if x.SIR_ok else "non", f"{x.canaux_par_cellule:.2f}",
                                                      f"{x.Abonnes_cellule:.0f}", f"{x.Actifs_cellule:.1f}"))
        vz.tracer_comparaison_motifs(self.fig_cmp, cmp, r.SIR_min_dB)
        self.canvas_cmp.draw()

        self.arbre_env.delete(*self.arbre_env.get_children())
        for nom, x in be.comparer_environnements(p).items():
            self.arbre_env.insert("", tk.END, values=(nom, be.ENVIRONNEMENTS[nom], f"{x.R_km:.2f}",
                                                      f"{x.Surface_cellule_km2:.1f}", x.nb_sites_zone,
                                                      f"{x.SIR_dB:.2f}", x.N_min))
        vz.tracer_densite(self.fig_dens, p, r)
        self.canvas_dens.draw()
        self.statut.config(text="Calcul effectué (paramètres non sauvegardés tant que vous ne cliquez pas "
                                "sur « Sauvegarder »).")
        if r.avertissements:
            messagebox.showwarning("Avertissement", "\n\n".join(r.avertissements))

    def charger(self):
        chemin = filedialog.askopenfilename(initialdir=DOSSIER, filetypes=[("JSON", "*.json")])
        if not chemin:
            return
        try:
            self.params = be.charger_params(chemin)
        except Exception as e:  # noqa: BLE001
            messagebox.showerror("Erreur de lecture", str(e))
            return
        self.chemin_params = Path(chemin)
        self._remplir_formulaire()
        self.calculer()
        self.statut.config(text=f"Chargé : {chemin}")

    def sauvegarder(self):
        try:
            p = self._lire_formulaire()
            be.sauvegarder_params(p, self.chemin_params)
        except Exception as e:  # noqa: BLE001
            messagebox.showerror("Erreur de sauvegarde", str(e))
            return
        self.params = p
        self.statut.config(text=f"Sauvegardé : {self.chemin_params}")

    def exporter_png(self):
        if self.res is None:
            return
        chemin = filedialog.asksaveasfilename(initialdir=DOSSIER, defaultextension=".png",
                                              initialfile=f"plan_cellulaire_N{self.res.N}.png",
                                              filetypes=[("PNG", "*.png")])
        if chemin:
            fig = Figure(figsize=(13, 8), dpi=150)
            vz.tracer_plan(fig, self.params, self.res, self.alloc, self.grille)
            fig.savefig(chemin, bbox_inches="tight", facecolor="white")
            self.statut.config(text=f"Plan exporté : {chemin}")

    def exporter_comparatif(self):
        if not self.cmp:
            return
        chemin = filedialog.asksaveasfilename(initialdir=DOSSIER, defaultextension=".csv",
                                              initialfile="tableau_comparatif.csv",
                                              filetypes=[("CSV", "*.csv")])
        if chemin:
            be.exporter_comparatif_csv(self.cmp, chemin)
            self.statut.config(text=f"Comparatif exporté : {chemin}")

    def exporter_csv(self):
        if self.grille is None:
            return
        chemin = filedialog.asksaveasfilename(initialdir=DOSSIER, defaultextension=".csv",
                                              initialfile=f"allocation_N{self.res.N}.csv",
                                              filetypes=[("CSV", "*.csv")])
        if chemin:
            be.exporter_allocation_csv(self.grille, chemin)
            self.statut.config(text=f"Allocation exportée : {chemin}")


if __name__ == "__main__":
    Application().mainloop()
