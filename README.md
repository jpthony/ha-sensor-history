# sensor-history-card

[English](README.en.md) | **Français**

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/jpthony)

Carte Lovelace custom pour Home Assistant - historique longue durée d'un capteur.
Reproduit les graphiques de Domoticz (tableau mensuel, barres, courbe variation, comparaison N vs N-1).

## Captures d'écran

<img src="docs/screenshot-desktop.png" width="420" alt="Vue tableau mensuel">

<details>
<summary>Autres vues (Moyennes, Variation, Comparaison, Paramètres, drill-down mensuel)</summary>
<br>

<img src="docs/screenshot-averages.png" width="420" alt="Vue Moyennes">
<img src="docs/screenshot-variation.png" width="420" alt="Vue Variation">
<img src="docs/screenshot-compare.png" width="420" alt="Vue Comparaison">
<img src="docs/screenshot-settings.png" width="420" alt="Vue Paramètres">
<img src="docs/screenshot-drilldown.png" width="420" alt="Détail d'un mois (clic sur une ligne du tableau)">

</details>

## Architecture

```
Capteur HA  →  custom_component Python  →  SQLite  →  Carte Lovelace JS
(entity)       (enregistre min/max/avg      (config/     (4 vues graphiques
                chaque jour + flush          sensor_       + drill-down
                horaire de sécurité)         history.db)   journalier)
```

## Installation

> **Important** : HACS n'installe que le backend Python (catégorie "Intégration"). La carte
> Lovelace, elle, se copie toujours manuellement (étape 2 ci-dessous) - c'est une limitation de
> HACS, pas un oubli.

### 1. Backend Python (l'intégration)

**Option A - via HACS (recommandé)**

[![Ouvrir dans HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=jpthony&repository=ha-sensor-history&category=integration)

Clique sur le badge ci-dessus (nécessite HACS déjà installé sur ton Home Assistant), confirme
l'ajout du dépôt, puis télécharge "Sensor History (SQLite)" depuis HACS → Intégrations.
Ne redémarre pas encore HA - fais d'abord l'étape 2.

**Option B - copie manuelle**

Copier le dossier `custom_components/sensor_history/` dans votre dossier de configuration HA :

```
config/
  custom_components/
    sensor_history/
      __init__.py
      manifest.json
```

**Dans les deux cas**, ajouter dans `configuration.yaml` :

```yaml
sensor_history:
  sensors:
    - entity_id: sensor.temperature_entree
      name: Température Entrée
    - entity_id: sensor.temperature_exterieure
      name: Température Extérieure
```

### 2. Carte Lovelace (toujours manuelle)

Copier `sensor-history-card.js` dans `config/www/community/sensor-history-card/sensor-history-card.js`.

Ajouter dans les ressources Lovelace (Paramètres → Tableaux de bord → ⋮ → Ressources) :

```
/local/community/sensor-history-card/sensor-history-card.js
```

Type : **Module JavaScript**

### 3. Redémarrer Home Assistant

### 4. Ajouter la carte

Dans votre tableau de bord, ajouter une carte manuelle :

```yaml
type: custom:sensor-history-card
entity: sensor.temperature_entree
name: Température Entrée
unit: °C
language: fr   # ou "en" - facultatif, "fr" par défaut
```

La langue se change aussi via l'éditeur visuel de la carte (icône "éditeur visuel" dans la boîte de dialogue de configuration).

---

## Base de données SQLite

Le fichier `sensor_history.db` est créé automatiquement dans `config/` au premier démarrage.

### Table `daily_stats`

```sql
CREATE TABLE daily_stats (
  entity_id  TEXT,
  date       TEXT,        -- 'YYYY-MM-DD'
  min_val    REAL,        -- minimum du jour
  max_val    REAL,        -- maximum du jour
  avg_val    REAL,        -- moyenne du jour
  sample_cnt INTEGER,     -- nombre de mesures enregistrées
  PRIMARY KEY (entity_id, date)
);
```

### Stratégie de sauvegarde

| Moment | Action |
|---|---|
| À chaque changement d'état du capteur | Valeur ajoutée au buffer RAM |
| Toutes les heures (`:00:30`) | Flush partiel → SQLite mis à jour, buffer conservé |
| À `00h01` chaque nuit | Flush final du jour → SQLite, buffer vidé |
| Au démarrage de HA | Reprise des stats du jour depuis SQLite (protection contre perte de données) |

> La perte de données maximale en cas de redémarrage inopiné est de **1 heure**.

---

## API REST

Le composant expose 10 endpoints authentifiés (token longue durée requis).

> **Créer un token** : Profil HA → Jetons d'accès longue durée → Créer un jeton

### GET - Lecture

| Endpoint | Paramètres | Description |
|---|---|---|
| `/api/sensor_history/years` | `entity_id` | Années disponibles en base |
| `/api/sensor_history/monthly` | `entity_id`, `year` | Stats min/max/avg par mois |
| `/api/sensor_history/daily` | `entity_id`, `year`, `month` | Stats min/max/avg par jour |

**Exemples :**
```bash
# Années disponibles
curl -H "Authorization: Bearer TOKEN" \
  "http://[IP-HA]:8123/api/sensor_history/years?entity_id=sensor.temperature_entree"

# Stats mensuelles 2026
curl -H "Authorization: Bearer TOKEN" \
  "http://[IP-HA]:8123/api/sensor_history/monthly?entity_id=sensor.temperature_entree&year=2026"

# Stats journalières mars 2026
curl -H "Authorization: Bearer TOKEN" \
  "http://[IP-HA]:8123/api/sensor_history/daily?entity_id=sensor.temperature_entree&year=2026&month=3"
```

### PATCH - Correction d'une valeur

Permet de corriger `min`, `max` et/ou `avg` d'une journée existante.
Seuls les champs fournis sont mis à jour.

```bash
curl -X PATCH \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_id": "sensor.temperature_entree", "date": "2026-03-29", "max": 14.5}' \
  "http://[IP-HA]:8123/api/sensor_history/daily"
```

Retourne la ligne corrigée :
```json
{"date": "2026-03-29", "min": 10.3, "max": 14.5, "avg": 11.05, "samples": 48}
```

### POST - Flush manuel

Force l'écriture immédiate du buffer RAM vers SQLite sans attendre l'heure suivante.

```bash
# Flush d'un capteur spécifique
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_id": "sensor.temperature_entree"}' \
  "http://[IP-HA]:8123/api/sensor_history/flush"

# Flush de tous les capteurs
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' \
  "http://[IP-HA]:8123/api/sensor_history/flush"
```

### POST - Import depuis le recorder HA

Récupère les *long-term statistics* déjà enregistrées par Home Assistant pour ce capteur
(table `statistics`, jamais purgée automatiquement - contrairement aux 10 jours de l'historique
brut) et comble les jours absents de `daily_stats`. N'écrase jamais une journée déjà présente.

Ne fonctionne que si le capteur a (ou a eu) `state_class: measurement` dans HA - sans quoi
aucune statistique long terme n'existe côté recorder.

Accessible aussi depuis la carte : onglet ⚙️ Paramètres → "Importer l'historique Home Assistant".

```bash
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_id": "sensor.temperature_entree"}' \
  "http://[IP-HA]:8123/api/sensor_history/import"
```

Retourne un résumé de l'import :
```json
{"entity_id": "sensor.temperature_entree", "imported_days": 742, "first_date": "2023-11-02", "last_date": "2025-12-07"}
```

### GET - Export CSV

Télécharge l'historique complet d'un capteur au format CSV (`entity_id,date,min,max,avg,samples`).
Accessible aussi depuis la carte : onglet ⚙️ Paramètres → "Exporter en CSV".

```bash
curl -H "Authorization: Bearer TOKEN" \
  "http://[IP-HA]:8123/api/sensor_history/export_csv?entity_id=sensor.temperature_entree" \
  -o historique.csv
```

### POST - Import CSV

Importe un fichier CSV au même format (`entity_id,date,min,max,avg,samples`, avec en-tête ;
la colonne `entity_id` est optionnelle pour la compatibilité avec d'anciens exports).
Contrairement à l'import recorder, **cet import écrase** les journées déjà présentes pour les
dates du fichier - c'est une action explicite de l'utilisateur sur des données qu'il fournit
lui-même (restauration d'un export, correction en masse, migration depuis un autre système).
Les lignes malformées (date invalide, valeur non numérique) sont ignorées et comptées à part ;
si le fichier précise un `entity_id` différent de celui de la requête, ces lignes sont aussi
ignorées (comptées séparément) plutôt qu'importées sur le mauvais capteur.

Accessible aussi depuis la carte : onglet ⚙️ Paramètres → "Importer un CSV" (sélection de fichier).

```bash
jq -n --arg entity_id "sensor.temperature_entree" --rawfile csv historique.csv \
  '{entity_id: $entity_id, csv: $csv}' | \
curl -X POST \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d @- \
  "http://[IP-HA]:8123/api/sensor_history/import_csv"
```

Retourne un résumé de l'import :
```json
{"entity_id": "sensor.temperature_entree", "imported_rows": 365, "skipped_rows": 0, "mismatched_rows": 0, "first_date": "2025-01-01", "last_date": "2025-12-31"}
```

---

## Vues disponibles

### Vue annuelle

| Onglet | Description |
|---|---|
| 📋 Tableau mensuel | Min / Moy / Max par mois + tendance, tri par colonne |
| 📊 Moyennes | Graphique barres (rouge = mois le plus chaud, bleu = mois en cours) |
| 📈 Variation | Courbe avec zone ombrée min/max et ligne moyenne |
| 🔄 Comparaison | Comparaison des moyennes sur 3 années côte à côte |

### Drill-down mensuel

Clic sur un mois (tableau ou graphique barres) → vue détaillée du mois :
- Fil d'Ariane avec bouton **← Retour**
- Stats du mois (jour le plus chaud, plus froid, moyenne)
- Tableau journalier : numéro, nom du jour, avg/min/max, tendance
- Graphique barres journalier
- Courbe de variation journalière min/max/avg

---

## Logs HA

Pour vérifier que le composant fonctionne correctement :

**Paramètres → Système → Journaux** → rechercher `sensor_history`

Messages attendus :
```
sensor_history: base initialisée → /config/sensor_history.db
sensor_history: surveillance active pour ['sensor.temperature_entree']
sensor_history: flush horaire → 2026-03-29
sensor_history: flush minuit → 2026-03-29
```

---

## Feuille de route

- [x] Importer l'historique existant de HA (long-term statistics du recorder)
- [ ] Vue détail journalier heure par heure
- [x] Export / import CSV
- [ ] Support multi-capteurs sur un même graphique
- [ ] Alertes (seuil min/max dépassé)
