# DITHERTONE Web

Webapp de dithering gratuite avec 44 algorithmes. Upload d'images et vidéos avec effets en temps réel.

## Déploiement sur Vercel via GitHub (100% gratuit)

### Prérequis

- Un compte **GitHub** → [github.com](https://github.com)
- Un compte **Vercel** → [vercel.com](https://vercel.com) (connexion avec GitHub)
- **Node.js** installé sur ton PC → [nodejs.org](https://nodejs.org) (version 18+)
- **Git** installé → [git-scm.com](https://git-scm.com)

---

### Étape 1 — Tester en local

```bash
# Dans le dossier du projet
npm install
npm run dev
```

Ouvre http://localhost:5173 pour vérifier que tout fonctionne.

---

### Étape 2 — Créer le repo GitHub

1. Va sur [github.com/new](https://github.com/new)
2. Nom du repo : `dithertone-web`
3. Laisse en **Public** (gratuit)
4. Ne coche PAS "Add a README" (on en a déjà un)
5. Clique **Create repository**

---

### Étape 3 — Push le code sur GitHub

Dans ton terminal, depuis le dossier du projet :

```bash
git init
git add .
git commit -m "Initial commit - DitherTone Web"
git branch -M main
git remote add origin https://github.com/TON-USERNAME/dithertone-web.git
git push -u origin main
```

> Remplace `TON-USERNAME` par ton nom d'utilisateur GitHub.

---

### Étape 4 — Déployer sur Vercel

1. Va sur [vercel.com](https://vercel.com) et connecte-toi avec GitHub
2. Clique **"Add New..." → "Project"**
3. Tu verras ta liste de repos GitHub → clique **Import** à côté de `dithertone-web`
4. Vercel détecte automatiquement que c'est un projet Vite :
   - **Framework Preset** : Vite
   - **Build Command** : `npm run build`
   - **Output Directory** : `dist`
5. Clique **Deploy**
6. Attends ~30 secondes → ton site est en ligne !

Tu recevras une URL du type : `https://dithertone-web.vercel.app`

---

### Étape 5 — Mises à jour automatiques

Désormais, chaque `git push` sur la branche `main` déclenche automatiquement un nouveau déploiement sur Vercel.

```bash
# Après une modification :
git add .
git commit -m "Ajout de tel feature"
git push
```

Vercel redéploie automatiquement en ~30 secondes.

---

### (Optionnel) Domaine personnalisé

1. Dans le dashboard Vercel de ton projet → **Settings → Domains**
2. Ajoute ton domaine (ex: `dithertone.monsite.com`)
3. Configure les DNS chez ton registrar selon les instructions Vercel
4. HTTPS est automatique et gratuit

---

## Structure du projet

```
dithertone-web/
├── index.html          ← Page HTML principale
├── package.json        ← Dépendances et scripts
├── vite.config.js      ← Config Vite
├── .gitignore          ← Fichiers ignorés par Git
└── src/
    ├── main.jsx        ← Point d'entrée React
    └── App.jsx         ← Composant principal (44 algorithmes)
```

## Limites du plan gratuit Vercel

- Déploiements illimités
- 100 Go de bande passante / mois
- Builds jusqu'à 45 min
- Pas de limitation sur les projets perso

Largement suffisant pour ce type de projet.
