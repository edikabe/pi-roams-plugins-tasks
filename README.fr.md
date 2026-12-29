# Tasks

[English](README.md) · [Autres plugins Pi Roam](https://edikabe.github.io/pi-roam-plugins/) · [Feuille de route](https://github.com/edikabe/pi-roam-tasks/blob/main/ROADMAP.md)

**Lance une session Pi depuis une carte Kanban.** Décris la tâche une seule fois, puis clique sur ▶. Pi transmet le titre et la description à une nouvelle session. La carte passe dans **En cours** et affiche l’état de la session. Clique sur cet état pour retrouver la discussion.

![Tasks dans Pi Roam : six colonnes Kanban, une tâche urgente bloquée, des sessions liées et le bouton Nettoyer dans Terminées.](docs/screenshots/kanban-fr.png)

## Démarrage rapide

Dans **Plugins → Ajouter un plugin**, colle cette adresse :

```text
git:github.com/edikabe/pi-roam-tasks
```

Ouvre **Tasks** dans le sélecteur d’applications pour voir tout le tableau, ou choisis **+ → Tasks** à côté d’une discussion. Les deux vues se mettent à jour en direct. Clique sur **Nouvelle tâche**, saisis un titre et appuie sur **⌘/Ctrl + Entrée** pour enregistrer.

## Filtrer par discussion

L’application s’ouvre sur **Toutes les tâches**. À côté du chat, **Cette discussion** affiche les tâches créées ici par les agents, les cartes liées manuellement et celle qui a lancé la session. **Sans discussion** retrouve les cartes sans aucun de ces liens. La recherche par titre et **Nettoyer** s’appliquent uniquement aux cartes filtrées.

Dans le panneau, **Lier à cette discussion** est coché par défaut à la création. Pour associer une carte existante, passe sur **Toutes les tâches**, ouvre la carte, coche la case et enregistre. Répète l’opération dans une autre discussion pour garder les deux liens. Clique sur le nom d’une discussion pour l’ouvrir. Dissocier une carte ne supprime aucune discussion et ne défait pas un lancement avec ▶. Les filtres ne changent pas les droits d’accès.

## Filtrer par espace

Dans le panneau latéral, choisis **Cet espace** ou un espace parent pour inclure les discussions de tous ses sous-espaces. C’est la hiérarchie de Pi Roam qui compte, pas le dossier sur le disque. Une carte apparaît une seule fois si au moins une discussion liée se trouve dans cette branche. Si deux espaces portent le même nom, leur chemin permet de les distinguer. Déplacer une discussion actualise la vue automatiquement. Si la discussion ouverte quitte l’espace sélectionné, le filtre revient à **Cette discussion**. **Global** inclut les discussions accessibles, tandis que **Toutes les tâches** inclut aussi les cartes sans discussion.

## Travailler avec tes agents

- **Organise le travail en six colonnes.** Fixe une priorité et déplace les cartes par glisser-déposer ou avec le menu de chaque carte sur mobile.
- **Repère les sessions qui attendent ta réponse.** Une carte indique si l’agent travaille, a besoin de toi ou est au repos. « Au repos » ne veut pas dire « Terminée » : tu peux encore vérifier le résultat.
- **Mets le tableau à jour depuis la discussion.** Essaie par exemple : « Liste les tâches bloquées, puis déplace “Réparer les liens de partage expirés” dans À vérifier. »
- **Choisis les tâches à nettoyer.** Filtre par titre, puis clique sur **Nettoyer** dans **Terminées**. Vérifie le nombre de cartes avant de confirmer leur suppression définitive. Les cartes masquées par le filtre et les sessions liées sont conservées.

## Migrer depuis `local.tasks` (facultatif)

Les tableaux ont des données et des outils distincts. **Fais l’import avant de créer ta première carte.**

1. Active temporairement les deux plugins sur le même Pi. L’import a été testé avec `local.tasks` 0.4.0. Attends la fin des démarrages de session et suspends les modifications du tableau d’origine.
2. Dans le tableau **vide** de l’application Tasks (`edikabe.tasks`), clique sur **Importer depuis local.tasks** et confirme. La copie inclut toutes les cartes, quel que soit le filtre. Elle conserve les identifiants, titres, descriptions, priorités, colonnes, dates de création, liens vers les sessions et envois en attente. Aucun message n’est envoyé. Le tableau d’origine reste intact. L’import est refusé si le nouveau tableau contient déjà des tâches.
3. Compare les cartes et leurs liens. Vérifie séparément les permissions des outils du nouveau plugin, puis désactive `local.tasks`. Les deux tableaux ne sont pas synchronisés : les changements ne sont pas répercutés dans l’ancien tableau. Le bouton d’import est masqué en l’absence du plugin d’origine.

## Accès et stockage

Pi conserve un tableau de 500 tâches maximum. Seuls les propriétaires de Pi peuvent l’ouvrir. **Par défaut, les agents de toutes les sessions peuvent lire et modifier l’ensemble du tableau.** Limite leurs outils par espace dans **Réglages → Outils des agents → Tasks**. Seule une personne peut lancer une session depuis une carte ou nettoyer les tâches terminées en groupe.

L’interface suit la langue de Pi (français ou anglais). Le plugin nécessite Pi Roam 1.x à partir de la version 1.12.

## Développement

Avec Node.js 26.15.1 ou une version ultérieure et Chrome ou Chromium, lance `npm ci --ignore-scripts`, `npm run check`, `npm test` et `npm run test:page`. Définis `CHROMIUM_BIN` si nécessaire. Les tests utilisent des serveurs Pi isolés, des tâches fictives et un modèle simulé.

Adaptation par Edikabe de [Tasks d’Oleg Mayhopar](https://github.com/Mayhopar/i-need-to-pi/tree/0796bb3f48fa3e700b0ec544d800ad5156e563fa/tasks). [Licence MIT](LICENSE) · [Mentions tierces](THIRD-PARTY-NOTICES.md).
