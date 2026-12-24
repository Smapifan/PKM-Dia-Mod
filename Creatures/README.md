# CREATURES — Echoes of the Wild

Ein eigenständiges, Pokémon-inspiriertes Kreaturen-Abenteuer mit originaler Pixelgrafik.

## Starten

Den Ordner `Creatures/` vollständig behalten und `index.html` in einem modernen Browser öffnen. Die lokalen Dateien in `assets/` und `i18n.js` werden benötigt. Es gibt keine externen Bibliotheken und keinen Serverzwang.

## Pixel-Art-Assets

- `assets/player.png`: eigener 16×24-Spieler-Spritesheet mit vier Blickrichtungen und vier Laufbildern je Richtung.
- `assets/creatures.png`: sechs eigens entworfene Kreaturen-Sprites.
- `assets/tiles.png`: Pixel-Art-Kacheln für Gras, Wege, Bäume und Wasser.
- Die Canvas-Renderer skalieren die Sprites mit deaktiviertem Image-Smoothing, damit die Pixel scharf bleiben.

## Sprachen (I18N)

Deutsch, English, Français, Español, Italiano, 日本語, Português, 한국어 und 简体中文. Die Sprache wird automatisch anhand der Browsersprache gewählt und kann jederzeit im Menü geändert werden. Die Auswahl wird lokal gespeichert.

## Spielinhalt

- Drei auswählbare Startgefährten und sechs eigene Kreaturenarten
- Erkundbare Karte mit Touch-Steuerung und Tastatursteuerung (WASD/Pfeiltasten)
- Laufanimationen für den Spieler in vier Richtungen
- Zufallsbegegnungen im hohen Gras
- Rundenbasierte Kämpfe mit Angriff, Talent, Schutz und Bindekugeln
- Team mit bis zu vier Kreaturen, Levelaufstiegen und Erfahrung
- Ziel: drei unterschiedliche Kreaturen kennenlernen und den Leuchtstein erreichen
- Automatischer Spielstand im `localStorage` des Browsers

## Steuerung

- Bewegung: WASD oder Pfeiltasten
- Mobilgeräte: Richtungstasten unter der Karte
- Im Kampf: Aktionen über die Schaltflächen auswählen

## Daten und Rechte

Das Spiel ist ein eigenständiger Fan-Prototyp mit eigens benannten Kreaturen und selbst erstellten Pixel-Art-Sprites. Es benötigt keine Pokémon-ROM und bindet keine extrahierten Nintendo-DS-Dateien ein.

Version: 0.2
