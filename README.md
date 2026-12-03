# ami-parkour — Calculateur de station de rendez-vous (Métro de Paris)

Application web complète permettant de trouver la **meilleure station de métro à Paris** pour réunir de **2 à 8 personnes** en optimisant et équilibrant leurs temps de trajet réels sur les lignes **1 à 14** (ainsi que **3bis** et **7bis**).

---

## Charte Graphique & Identité Visuelle (`ui-ux-director`)

### Palette de l'application
- **Primaire / Accent / CTA** : `#4bc0ad` (Turquoise / Vert d'eau)
- **Surfaces & Panneaux** : `#ffffff` (Blanc pur)
- **Structure / Titres / États actifs** : `#004fa3` (Bleu profond)

### Palette officielle des lignes du métro parisien
Centralisée dans [`src/constants/metroLines.ts`](./src/constants/metroLines.ts) (et ré-exportée dans [`metroLines.ts`](./metroLines.ts)) :
- **Ligne 1** : `#FFCE00` (texte noir)
- **Ligne 2** : `#0064B0` (texte blanc)
- **Ligne 3** : `#9F9825` (texte blanc)
- **Ligne 3bis** : `#98D4E2` (texte noir)
- **Ligne 4** : `#C04191` (texte blanc)
- **Ligne 5** : `#F28E42` (texte noir)
- **Ligne 6** : `#83C491` (texte noir)
- **Ligne 7** : `#F3A4BA` (texte noir)
- **Ligne 7bis** : `#83C491` (texte noir)
- **Ligne 8** : `#CEADD2` (texte noir)
- **Ligne 9** : `#D5C900` (texte noir)
- **Ligne 10** : `#E3B32A` (texte noir)
- **Ligne 11** : `#8D5E2A` (texte blanc)
- **Ligne 12** : `#00814F` (texte blanc)
- **Ligne 13** : `#98D4E2` (texte noir)
- **Ligne 14** : `#662483` (texte blanc)

---

## Démarrage rapide

```bash
# 1. Installer les dépendances
npm install

# 2. (Optionnel) Configurer la clé API PRIM Île-de-France Mobilités
cp .env.example .env
# Renseigner PRIM_API_KEY dans .env

# 3. Lancer le serveur de développement
npm run dev
```

L'application fonctionne immédiatement sur `http://localhost:3000` (même sans clé API grâce au moteur de graphe topologique local couvrant les 320 stations du métro parisien).
