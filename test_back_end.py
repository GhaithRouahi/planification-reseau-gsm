"""Tests unitaires du back_end :  python -m unittest -v test_back_end"""
import math
import unittest

import back_end as be

PARAMS = dict(be.PARAMS_DEFAUT)


class TestBilan(unittest.TestCase):
    def test_mapl(self):
        self.assertEqual(be.puissance_tx(43, 23), 23)
        self.assertAlmostEqual(be.mapl(23, -100, 2), 125.0)

    def test_fspl_900mhz_1km(self):
        # 32.44 + 20log10(1) + 20log10(900) ≈ 91.5 dB
        self.assertAlmostEqual(be.fspl_db(1, 900), 91.53, places=1)

    def test_rayon_inverse_pathloss(self):
        R = be.rayon_cellule(125, 91.53, 3.5, 1)
        self.assertAlmostEqual(be.pathloss(R, 91.53, 3.5, 1), 125, places=9)


class TestMotif(unittest.TestCase):
    def test_ij(self):
        self.assertEqual(be.trouver_ij(7), (2, 1))
        self.assertEqual(be.trouver_ij(9), (3, 0))
        self.assertIsNone(be.trouver_ij(5))

    def test_sir_valeurs_cours(self):
        # n = 4, N = 7 -> 18.66 dB (valeur classique)
        self.assertAlmostEqual(be.sir_db(7, 4), 18.66, places=2)
        self.assertAlmostEqual(be.sir_db(9, 3.5), 17.27, places=2)

    def test_N_min(self):
        self.assertEqual(be.N_minimal(17, 3.5), 9)
        self.assertEqual(be.N_minimal(18, 4), 7)


class TestAllocation(unittest.TestCase):
    def _verif(self, alloc, Nf, N):
        tous = sorted(c for g in alloc.values() for c in g)
        self.assertEqual(tous, list(range(1, Nf + 1)))          # aucun canal perdu ni dupliqué
        tailles = [len(alloc[g]) for g in range(1, N + 1)]
        self.assertLessEqual(max(tailles) - min(tailles), 1)   # équilibré
        self.assertEqual(tailles, sorted(tailles, reverse=True))  # surplus sur les premiers groupes

    def test_entrelacee(self):
        a = be.allouer_canaux(124, 9, "entrelacee")
        self._verif(a, 124, 9)
        self.assertEqual(a[1][:3], [1, 10, 19])

    def test_contigue(self):
        a = be.allouer_canaux(124, 7, "contigue")
        self._verif(a, 124, 7)
        self.assertEqual(a[1], list(range(1, 19)))


class TestGrille(unittest.TestCase):
    def test_distance_cocanal_egale_D(self):
        for N in (3, 4, 7, 9, 12, 13):
            p = dict(PARAMS, N=N)
            res, alloc, grille = be.planifier(p)
            self.assertEqual(len(grille), 49)
            self.assertEqual({c.groupe for c in grille}, set(range(1, N + 1)))
            self.assertAlmostEqual(be.distance_min_cocanal(grille), res.D_km, places=6)

    def test_voisins_differents(self):
        aff = be.AffecteurMotif(7)
        dirs = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, -1), (-1, 1)]
        for q in range(-5, 6):
            for r in range(-5, 6):
                for dq, dr in dirs:
                    self.assertNotEqual(aff.groupe(q, r), aff.groupe(q + dq, r + dr))


class TestValidation(unittest.TestCase):
    def test_N_invalide(self):
        with self.assertRaises(ValueError):
            be.valider_params(dict(PARAMS, N=5))

    def test_T_act(self):
        with self.assertRaises(ValueError):
            be.valider_params(dict(PARAMS, T_act=1.5))

    def test_champs_entiers(self):
        for cle, val in (("Nf", 124.7), ("N", 7.5), ("grille_lignes", 7.2), ("Nf", "124"), ("N", True)):
            with self.subTest(cle=cle, val=val), self.assertRaises(ValueError):
                be.valider_params(dict(PARAMS, **{cle: val}))
        be.valider_params(dict(PARAMS, Nf=124.0, N=9.0))   # flottants entiers acceptés

    def test_avertissement_mapl(self):
        self.assertEqual(be.calculer(PARAMS).avertissements, [])
        r = be.calculer(dict(PARAMS, P_sens_dBm=-60))      # MAPL = 85 dB < PL(d0) = 91.5 dB
        self.assertEqual(len(r.avertissements), 1)
        self.assertLess(r.R_km, PARAMS["d0_km"])
        self.assertIn("AVERTISSEMENT", be.resume_texte(r, dict(PARAMS, P_sens_dBm=-60)))


class TestExports(unittest.TestCase):
    def test_comparatif_csv(self):
        import csv, os, tempfile
        chemin = os.path.join(tempfile.mkdtemp(), "cmp.csv")
        be.exporter_comparatif_csv(be.comparer_motifs(PARAMS, (3, 7, 9)), chemin)
        with open(chemin, encoding="utf-8") as f:
            lignes = list(csv.DictReader(f, delimiter=";"))
        self.assertEqual([l["N"] for l in lignes], ["3", "7", "9"])
        self.assertEqual([l["SIR_ok"] for l in lignes], ["False", "False", "True"])
        self.assertAlmostEqual(float(lignes[2]["SIR_dB"]), 17.27, places=2)

    def test_gps(self):
        lat, lon = be.km_vers_gps(10.0, -5.0, 36.8, 10.18)
        x, y = be.gps_vers_km(lat, lon, 36.8, 10.18)
        self.assertAlmostEqual(x, 10.0, places=9)
        self.assertAlmostEqual(y, -5.0, places=9)
        self.assertAlmostEqual(lat - 36.8, -5.0 / 111.32, places=12)
        res, alloc, grille = be.planifier(dict(PARAMS, lat0_deg=36.8, lon0_deg=10.18))
        centre = min(grille, key=lambda c: abs(c.x_km) + abs(c.y_km))
        self.assertAlmostEqual(centre.lat_deg, 36.8)
        self.assertAlmostEqual(centre.lon_deg, 10.18)

    def test_gps_invalide(self):
        with self.assertRaises(ValueError):
            be.valider_params(dict(PARAMS, lat0_deg=95))


if __name__ == "__main__":
    unittest.main()
