# Truth or Drink

Truth or Drink ist ein mobiles Partyspiel mit rein clientseitigem HTML, CSS und Vanilla JavaScript. Es werden keine externen Abhängigkeiten benötigt; das Projekt kann direkt über GitHub Pages gehostet werden.

## Spielen

`index.html` lokal im Browser öffnen oder das Repository über GitHub Pages veröffentlichen. Namen, Spieleinstellungen und ein laufender Spielstand werden im `localStorage` des Browsers gespeichert.

## Fragen ergänzen

In der Einrichtung lassen sich mehrere Fragenkategorien gleichzeitig auswählen; „Alle auswählen“ und „Zurücksetzen“ steuern die Auswahl. „Gemischt“ nimmt alle eingebauten Kategorien. Eigene Fragen können im Textfeld mit `/` getrennt eingegeben werden; sie werden zusätzlich zu den ausgewählten Kategorien in die Rotation aufgenommen und lokal gespeichert.

Fragen und Modi liegen außerdem in `questions.js`. Jede Frage hat eine eindeutige `id` und einen anzuzeigenden Text. `[PLAYER]`, `[PLAYER1]` und `[PLAYER2]` werden zufällig mit anderen Spielern als der aktuell ausgewählten Person ersetzt. Fragen mit mehr Platzhaltern als verfügbaren Mitspielern werden für diese Runde ausgelassen. Neue Fragen lassen sich direkt zur passenden Modusgruppe hinzufügen:

```js
{
  id: "entspannt-21",
  text: "Welche Stärke würdest du gern von [PLAYER] übernehmen?",
}
```

Die Kategorien sind Klassisch, Entspannt, Geheimnisse, Dating und Stiften (Wer hier ...). Ältere gespeicherte Kategorieauswahlen werden auf die neuen Kategorien übertragen. Für eine neue Frage wird in `GAME_QUESTION_MODES` eine Gruppe mit eindeutiger `id`, sichtbarem `label` und einer `questions`-Liste ergänzt. Spieler werden per Fisher-Yates Shuffle in einem Shuffle Bag fair ausgewählt; niemand kommt erneut dran, bevor alle anderen einmal ausgewählt wurden. Fragen werden pro Spiel gespeichert und erst nach Ausschöpfung des gewählten Pools wiederholt.
