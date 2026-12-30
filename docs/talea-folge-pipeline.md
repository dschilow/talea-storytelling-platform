# Talea-Folge (`talea-folge-v1`)

Die Talea Originals („Bruno, der Flunkerfisch“, „Die Monster-Müllabfuhr“) lesen sich voll und lustig, weil eine Reihenbibel sie trägt: ein Wunder mit einer Regel, das eine echte Kindersituation wörtlich nimmt, Figuren mit unverwechselbarer Stimme, Running Gags, eine Folgenformel und drei Kapitel mit je 500–800 Wörtern. Eine normale Geschichte hat keine Bibel. Die Talea-Folge erfindet deshalb pro Geschichte eine und schreibt sie mit dem Handwerk der Originals.

## Umbau am 04.11.2026: wie Figurenabenteuer

Anlass: zwei Prod-Geschichten des Users, „Die Brücke spielt weiter“ (2.057 Wörter, 12,3 ¢) und „Der Kram läuft hinterher“ (1.853 Wörter, 13,6 ¢, ein Bild fehlte, Zauberer Merlin als Junge gemalt). Zu lang, zu teuer, und die Figurenabenteuer machten inzwischen bessere Geschichten und Bilder. Talea-Folge übernimmt deshalb deren Maschinerie; nur die Geschichte bleibt frei erfunden.

| | vorher | jetzt |
| --- | --- | --- |
| Länge (6–8, mittel) | 3 × 600–800 Wörter | 3 × 450–650 Wörter (`seriesBudget`) |
| Neue Figuren bis 8 Jahre | 2 | 1 (das Wunder) |
| Lektorat | Terra, bei schweren Fehlern ganze Geschichte neu | Haiku 5.5 mit dem Lektoratshandwerk der Serie, Sol repariert nur die zitierten Stellen (auch Kapiteltitel), höchstens zwei Runden, nur übernommen, wenn die Nachlese weniger Fehler findet |
| Bildregie | Terra, Kapitelbuch-Regie | Luna, Regie der Serie aus wörtlichen Zitaten (`directFolgePictures`), jedes Kind darf Cover und Seite 1 tragen |
| Bildmodell | FLUX 3 Klein | FLUX.2 klein 9B KV (`SERIES_IMAGE_MODEL`) |
| Bildprüfung | Terra (≈ 0,3 ¢ je Bild) | Luna + Jev, Reparaturleiter und 16-Aufruf-Deckel der Serie |
| Gastporträt | ungeprüft | Luna liest es, einmal neu gezeichnet bei Fehlern (0,01 ¢) |
| Wiederkehrende Gegenstände | – | Referenzplan der Serie |
| Bildstil-Wahl | nur Figurenabenteuer (und für Kunden verworfen) | beide Lanes, `imageStyle` bleibt bei Kunden erhalten |

**Neuzeichnen mit korrigiertem Prompt** (gilt auch für Figurenabenteuer, Vorschlag des Users): Scheitert ein Bild, bekommt Luna das fehlerhafte Bild, das Identitätsblatt, den vollständigen Prompt, die Textstelle und alle Befunde (Prüfung, Jev, Panel-Prüfung). Sie benennt die Ursache im Prompt und schreibt den vollständigen Prompt neu – derselbe Moment, dieselbe handelnde Figur, höchstens eine Figur weniger in einem Dreierbild, nur positive Wörter (FLUX malt, was eine Verneinung nennt; in den ersten Versuchen nannte Luna die feste Code-Zeile „No additional foreground children“ als Ursache der zusätzlichen Kinder). Der Code fügt die Identitätszeile samt Bindung wieder an (Gesicht, Brille und Kleidung bleiben bei ihrer Figur, Anatomie der Menschen, eine durchgehende Szene – ohne sie verlor Nora ihre Brille und die Porträts des Blatts schwebten über der Szene), dazu die Objekt-Referenzen, den Bildstil und die Wortlos-Zeile. Der vereinfachte Ein-Figuren-Rettungsplan erbt nie einen umgeschriebenen Prompt. Vergisst ihr Prompt eine Figur oder passt die Länge nicht, gilt ihre neu geschriebene Szene im Code-Prompt. Das Bild wird frisch gemalt, ohne angehängte Fehlersätze; jede weitere Runde schreibt den neuesten Prompt um. ≈ 0,1–0,2 ¢ je Neuzeichnung; eine unbrauchbare Umschreibung fällt auf die alte Reparatur zurück, `TALEA_SERIES_PROMPT_REWRITE=off` schaltet sie ab.

**Messung 04.11.2026** (sechs produktionsgleiche Piloten, 4 × Talea-Folge, 2 × Figurenabenteuer mit demselben Text): 16 von 36 umgeschriebenen Neuzeichnungen bestanden (alte Reparatur ≈ 3 von 14, nur Szene umgeschrieben 2 von 14), 16 von 20 durchgefallenen Bildern gerettet, 39 von 42 Bildern gedruckt; 7,6–7,7 ¢ pro Geschichte (11,7 ¢, wenn Flex den Text abbricht und Sol im Standardtarif schreibt). Weiter scheitern: ein Wunder, das Größe oder Material ändert (wachsende Korkkrone wird Goldkrone, schrumpfender Kuchen bleibt groß), und ein zusätzliches Kind auf einem vollen Dreier-Cover (die Produktion setzt dann ein Kapitelbild als Cover). Zwei Nebenfunde: Der Prüfer verlangte den Bootsnamen „Seegras“ am Bug (vier vergeudete Neuzeichnungen) – jetzt ist ein Gegenstand ohne Schrift ausdrücklich richtig; ein neuer grüner Troll mit roter Weste wurde als bekannter Film-Oger gemalt – neue Figuren bekommen jetzt ein eigenes Aussehen, das keine bekannte Film-, Spiel- oder Buchfigur hat. `scripts/character-series/pilot-v2.ts` gibt seit dem 04.11. das Bildmodell weiter; vorher baute es den FLUX-3-Regionsprompt, Serienpiloten waren also nicht produktionsgleich.

Neue Schreibregeln: Das Wunder ist die einzige Magie und gibt keiner Figur Körperteile dazu oder weg (FLUX kann wechselnde Arme nicht zählen: „Das Fernrohr mit den Greifarmen“ verlor 5 von 7 Bildern); ein Running Gag statt zwei; eine Eigenheit wird gezeigt, bevor ein Witz sie braucht; nach der Auflösung höchstens ≈ 150 Wörter; „Child reader first“ aus der Serie.

Piloten mit fiktiven Avataren (`scripts/episode/pilot.ts`, Produktionsweg ohne DB), eigene Lesung:

| Geschichte | Wörter | Kosten | Bilder | Text |
| --- | --- | --- | --- | --- |
| Märchen „Der Drache passt nicht“ | 1.520 | 6,7 ¢ | 6/7 | ≈ 8 |
| Abenteuer „Das Fernrohr mit den Greifarmen“ (vor Porträtprüfung und Körperteil-Regel) | 1.492 | 8,6 ¢ | 2/7 | ≈ 7,5 |
| Abenteuer „Die Beere im Höhlenbogen“ | 1.529 | 8,7 ¢ | 5/7 | ≈ 7 |
| Magie „Der aufgeblasene Flüsterhelfer“ | 1.549 | 7,3 ¢ | 4/7 (jedes Kapitel bebildert) | ≈ 7,5 |

Offene Bildfehler: FLUX malt eine Tier-Poolfigur doppelt (zweiter Bär), Kleidung wandert (Bens Warnweste an einer Nebenfigur), ein wachsendes Wunder bleibt im Bild so groß wie sein Porträt, Orte voller Schilder (Fundbüro) scheitern an Jevs Schrift-Erkennung. Pool-Porträts bleiben eine Fehlerquelle (Hexe Kräuterweis wird jung gemalt, weil ihr Porträt jung ist).

## Ablauf

Standard ist der **One-Shot** (ein Aufruf, Sol 6.1, Denkstufe niedrig). Sol bekommt die Methode der Originals (Kindersituation → ein Wunder mit einer Regel → der bequeme Ausweg macht es schlimmer → Beinahe-Entdeckung → stiller Moment → Mut vor anderen → Auflösung, die alles Angelegte einlöst → Schlussgag), die Schreibregeln und zwei echte Originals-Kapitel als Stilvorlage. Aus der Stilvorlage darf er nichts übernehmen. Dazu kommen vier per Seed gezogene Kindersituationen, drei genrepassende Orte, die Helden, Pool-Figuren, Artefakte, Wünsche, Lernziel und die Geschichten, die die Familie schon kennt. Sol plant still und schreibt vor die Kapitel nur einen kurzen Kopf: `IDEE`, `REGEL`, je Figur eine `FIGUR`-Zeile (Pool-ID oder Aussehen auf Englisch für die Bilder), `FUNDSTÜCK`, beim Lernmodus `WISSEN`, dann `TITEL` und `BESCHREIBUNG`.

Mit `TALEA_EPISODE_MODE=two-step` läuft die ältere Variante: erst Bibel und Kapitelplan als JSON (ein Aufruf, bei Strukturfehlern eine Reparatur), dann die Geschichte (ein Aufruf).

Danach in beiden Modi:
1. **Namen**: Bekommt eine neue Figur trotz Verbot einen Namen aus den Originals („Bruno“), wird sie überall umbenannt, statt die Geschichte für etwa 5 ¢ neu schreiben zu lassen. Namen von Helden und Pool-Figuren bleiben immer: Ein Kind namens Ella ist kein Kopierfehler.
2. **Deterministische Prüfung**: Kapitelzahl, Länge, Wörter aus der Stilvorlage, gesperrte Begriffe, mitgebrachtes Artefakt, Erzählerfrage am Kapitelende; weich: ein „Er“ nach zwei möglichen Figuren (oder nach einer Figur und „ihm/ihn“) und Kapiteltitel, die etwas zählen („Drei schlechte Einfälle“). Nur harte Fehler lösen genau eine Überarbeitung aus.
3. Die Bilderbuch-Hülle (`storybook-mode-generation.ts`) übernimmt Avatar-Entwicklung, Artefakt-Freischaltung und Pool-Rotation. Die Bilder laufen seit 2026-10-26 über die Maschinerie des Kapitelbuchs (`episode/pictures.ts`): jedes Kapitel wird an Absatzgrenzen in zwei Lesestücke geschnitten (`TALEA_EPISODE_PICTURES`, 1–3, Standard 2), die Bildregie nennt je Bild den Absatz, den es zeigt, und das Bild steht im Reader und im PDF direkt danach (`chapters.images`, `image_url` bleibt das erste Bild). `enforceCastPresence` stellt jede Figur, die in einem Kapitel handelt, in mindestens ein Bild dieses Kapitels (ein Held weicht nie); wer trotzdem in keinem Bild steht, steht im Log unter `figuresWithoutPicture`. Das Titelbild muss sich von allen Seitenbildern unterscheiden; scheitert es, springt ein sauberes Bild der ersten Hälfte ein, nie das letzte.

Code: `backend/story/episode/` (Encore-frei, LLM als Port), Tests `backend/story/episode/episode.test.ts`.

## Messung am 23.10.2026

32 Geschichten, nur Text, Sol und Luna direkt über die OpenAI-API, Gemini und der Flex-Test über OpenRouter (Testskript `scripts/episode/run.ts`), zusammen 2,25 $, dazu eine Prod-Story mit Bildern. Alle Bewertungen hat Claude selbst gelesen, auf derselben Skala wie das Lektorat der Originals.

| | Note (0–10) | Text-Kosten | Dauer |
| --- | --- | --- | --- |
| Heutige Standard-Lane (Dev-Engine, Kimi K2.6), Proben vom 15.10. | ≈ 4 | ≈ 9,5 ¢ (Audit Juli) | 2–4 min |
| **Talea-Folge One-Shot über OpenRouter-Flex** (Standard seit 23.10. abends) | **≈ 7,5–8** | **≈ 2,7 ¢** | **≈ 2 min** |
| Talea-Folge One-Shot im Standardtarif (Prod-Story 13c3a7d3, OpenRouter, ohne Cache) | ≈ 7 | 6,0 ¢ Text, 7,9 ¢ mit Bildern | ≈ 3 min |
| Talea-Folge One-Shot, OpenAI direkt (Tests) | ≈ 7,5–8 | 4,0–4,8 ¢ | ≈ 2 min |
| One-Shot mit Luna als Schreiberin | ≈ 5,5 (wirre Mechanik, blasse Witze) | 0,2 ¢ | 30 s |
| One-Shot mit Gemini 3.8 Flash | ≈ 6 (macht die Helden zu Brüdern, erfindet eine Brille, „Schnauze halten“) | 2,1 ¢ | 42 s |
| Talea-Folge zwei Schritte, Sol plant und schreibt | ≈ 7–8 (Schnitt ≈ 7,3) | 8,5–9,3 ¢ | ≈ 3 min |
| Talea-Folge zwei Schritte, Luna plant, Sol schreibt | ≈ 6,5–7 | ≈ 4 ¢ | ≈ 2 min |
| Originals, von der Pipeline geschrieben | ≈ 7–7,5 | 2–7 ¢ | |
| Originals, von Claude geschrieben | ≈ 8,5 | | |

Was die Prompts in vier Runden gelernt haben:
- Steht „eine Flunkerei“ in der Liste der Kindersituationen, wählt Sol jedes Mal die Bruno-Prämisse. Diese und die Monster-Prämisse gelten jetzt als vergeben.
- Sol hat Lieblingsmotive: alles allein schaffen, um Hilfe bitten, ein Fest mit Sitzkissen und Vorhang, eine Organisatorin mit Bleistift hinter dem Ohr, „Erst …, dann …“-Sprüche. Gegenmittel sind gezogene Situationen und Orte, ein Fest-Verbot und eine Liste abgenutzter Requisiten.
- Eigenschaften der Helden werden sonst zum Thema („Adrian tanzt“ ergab dreimal einen Tanzauftritt). Jetzt färben sie nur, wie die Helden handeln.
- Konkrete Beispiele in den Regeln landen wörtlich im Text („heiße Ohren“ stand in jeder Geschichte).
- Eine höhere Denkstufe beim Plan brachte nichts und kostete 3 ¢ mehr.
- Der JSON-Plan kostete so viel wie die Geschichte selbst (≈ 4.000 Ausgabe-Tokens), bei kurzen Geschichten mehr. Der One-Shot plant still und war beim Lesen gleich gut, bei halbem Preis.
- Flex über OpenRouter wurde für Sol tatsächlich bedient (`service_tier: flex`), halber Preis, gleiche Dauer. Bei OpenAI direkt war Flex am selben Tag ausgebucht (429). Lehnt OpenRouter Flex ab, wiederholt der Produktionsport den Aufruf im Standardtarif.
- Prod-Story „Dreizehn Pferde zum Frühstück“ (≈ 7/10): Der Titel versprach 13 Pferde, es kamen 6. Das Auslösewort „später“ wurde nie genannt, und ein Schild erklärte die Magie. Seitdem: Der Titel hält sein Versprechen, eine Figur nennt die Regel samt genauem Auslöser direkt nach dem ersten Effekt (das Kind weiß dann mehr als die Figuren), keine Erklär-Schilder. Probe danach („Drei Gänse auf der Treppe“): ≈ 8.
- Bilder: Bei 4 Figuren pro Bild plus zusätzlichen Requisiten brauchte dieselbe Story 10 Bilder für 4 Plätze, 2 blieben „flawed“. Jetzt höchstens 3 Figuren pro Bild, wie im Bilderbuch gemessen.
- Der System-Prompt (Regeln, Stilvorlage, Methode, ≈ 5.000 Tokens) ist für alle Familien einer Altersstufe gleich. Die familienabhängigen Teile (Namensliste, Helden) stehen im User-Prompt, damit der Anbieter-Cache greifen kann.
- Flex (halber Preis) war bei OpenAI für Sol in allen Testläufen ausgebucht. Der Produktionsport fällt dann ohnehin auf den Standardtarif zurück.

Beste Beispiele: `Logs/episode/r4-magic` („Da knurrt ein Nebelkissen!“), `p-fairy-sol` („Revanche auf vier Heuhufen“), `r2-fairy` („Der Frosch passt nicht“), `v-learn` (Lernmodus Reibung).

## Bildregie wie bei den Originals und Prompt-Cache (2026-12-27)

Gemessen mit `scripts/story-lab/pictures.ts` an fertigen Labor-Geschichten (r13), Bilder über OpenRouter, weil der Runware-Schlüssel in `.env.local` ungültig war (401).

- **Neue Bildregie** (`SCENE_FORMAT`, `SCENE_CAMERA`, `COVER_ART` in [character-series/pictures.ts](../backend/story/character-series/pictures.ts)): Jede Szene nennt Licht und Ort, je Figur Körper, Gesicht und Blickziel, dazu einen wechselnden Kamerablick. Das Titelbild ist ein Poster mit dem größten Zaubermoment. Vorbild sind die Szenentexte der Originals.
- **Sie gilt nur für FLUX 3 Klein** (`paintsRichScenes`). FLUX.2 behält die kurzen Beschreibungen: FLUX.2 klein 4B erfand aus den reichen Szenen Zusatzfiguren und Hände (4 von 12 Erstversuchen bestanden). Das Produktionsmodell FLUX.2 klein 9B KV war an dem Tag nicht messbar.
- **Umschalten**: Railway-Variable `TALEA_SERIES_IMAGE_MODEL=bfl:flux@3-image-klein`. Vorher mit gültigem Runware-Schlüssel eine Geschichte samt Bounding Boxes nachmessen: `bun --env-file=.env.local run scripts/story-lab/pictures.ts --story <r13-Ordner> --name flux3 --image-model bfl:flux@3-image-klein [--steps 10]`.

| FLUX 3 Klein, neue Regie | Erstversuche bestanden | gedruckt | Bildaufrufe |
|---|---|---|---|
| Der Stiefel läuft allein (Serie) | 4/7 | 7/7 | 10 |
| Psst, du Riesenschnecke! (Folge) | 6/7 | 7/7 | 8 |
| Die Aufräummaschine hat Hunger (Serie) | 4/7 | 6/7 | 12 |
| Zum Vergleich: neun Piloten mit FLUX.2 9B KV (04.11.) | 28/63 | 47/63 | ≈ 14 |

- **Kosten je Geschichte** (Folge): heute 8,7 ¢ (Text 3,6 · Regie 0,7 · Prüfung 2,1 · Bilder 2,3). Mit FLUX 3 8,7 ¢ bei 0,25 ¢ je Bild und 11,7 ¢ bei 0,5 ¢; Runware rechnet nach Rechenzeit ab und lag im Oktober/November zwischen 0,25 und 0,6 ¢. Weniger Schritte senken den Preis, sind aber noch nicht geprüft.
- **Prompt-Cache** ([storybook/prompt-cache.ts](../backend/story/storybook/prompt-cache.ts)): Der Regelteil des Schreibers (6.780 Tokens, je Altersband gleich) endet jetzt mit einem Cache-Punkt. Live gemessen: Input 0,98 → 0,17 ¢ (Sol 6.1 Flex) und 1,97 → 0,34 ¢ (Sol 6.2). Der Treffer gelingt, wenn in den letzten 30 Minuten eine Geschichte desselben Altersbands entstand. `TALEA_PROMPT_CACHE_TTL=12h` lohnt ab drei Geschichten je Altersband in 12 Stunden, `TALEA_PROMPT_CACHE=off` schaltet zurück. Nachmessen: `scripts/story-lab/prompt-cache-probe.ts`.
- **Verworfen**: Luna im Flex-Tarif (2 × 429, einmal über 100 s), Bildregie mit niedriger Denkstufe (halber Preis = 0,26 ¢, vergaß aber eine Figur in der Besetzung), weichere Stilzeile (5 von 7 statt 7 von 7).
- Porträts neuer Figuren haben jetzt ein ruhiges Gesicht mit geschlossenem Mund: Ein grinsendes Porträt grinste in allen sieben Bildern, auch im Ärger.

## Bilder kommen immer an (2026-12-31)

Anlass: Die Geschichte 80c6084e („Die Aufräummaschine hat Hunger“, 29.12.) erschien ohne ein einziges Bild. Runware hatte alle 15 Anfragen mit HTTP 401 `invalidApiKey` abgelehnt, der Schlüssel existiert dort nicht mehr. Der Code erkannte das nicht als Ausfall, hatte keinen zweiten Weg und konnte Bilder nicht nachholen.

- **Zweiter Weg** ([backend/ai/image-fallback.ts](../backend/ai/image-fallback.ts)): Lehnt Runware ab (Schlüssel, Guthaben, 5xx, nicht erreichbar), malt FLUX 3 Klein über OpenRouter (`black-forest-labs/flux-3-image-klein`, pauschal 0,8 ¢ je Bild statt etwa 0,16 ¢ bei Runware). Nach 401/402/403 gilt Runware zehn Minuten als zu, nach 5xx zwei Minuten, danach wird wieder zuerst Runware gefragt. Ein 429 schließt nie. Er läuft nur bei einem Ausfall, nie als Nachzeichner für ein misslungenes Bild. Fotos von Kindern (Foto-Avatar) gehen nie dorthin. Aus: `TALEA_IMAGE_FALLBACK=off`.
- **Vorher gefragt**: Die Pipeline fragt nach den Porträts `ai.imageRoute()` und lässt die Regie für den Maler schreiben, der wirklich malt (FLUX 3 = reiche Szenen). Auf dem zweiten Weg gilt `SERIES_FALLBACK_IMAGE_POLICY`: höchstens 12 Bilder, keine Neuzeichnung wegen eines Gegenstands.
- **Druckregel** (`seriesPicturePrintable`): Stimmen Figuren, Körper und Ort und weicht nur ein Gegenstand vom Text ab, wird das Bild nach höchstens einer Neuzeichnung gedruckt, statt die Seite leer zu lassen. Ein doppelter Gegenstand füllt nur ein Kapitel ohne Bild. Anatomie, falsche oder doppelte Figuren, Schrift, geteilte Bilder und Kindersicherheit bleiben gesperrt. Nachgerechnet an 23 gespeicherten Läufen: 129 bis 133 statt 116 von 154 geplanten Bildern, ohne einen Aufruf mehr. Gegenstandsfehler heilte die erste Neuzeichnung 10-mal von 21, jede weitere 3-mal von 11.
- **Kein Leerlauf mehr**: Abgelehnte Schlüssel werden je Bild einmal gefragt (vorher 15 Anfragen für 7 Bilder), Prompt-Korrekturen werden nicht mehr bezahlt, wenn das Bild danach am Deckel scheitert, und die Regie bekommt 16.000 statt 13.000 Tokens (2 von 22 gespeicherten Antworten waren abgeschnitten und mussten bezahlt wiederholt werden).
- **Nachmalen**: `POST /story/:id/pictures` ([backend/story/story-pictures-api.ts](../backend/story/story-pictures-api.ts)) malt die Bilder einer fertigen Geschichte ohne Bild, der Text bleibt. Im Reader steht dafür „Bilder jetzt malen“ ([SeriesArtNotice.tsx](../frontend/components/story/SeriesArtNotice.tsx)). Für Familien zweimal je Geschichte, ohne Münzen.
- **Sichtbar für Admins**: Die Kostenkarte am Ende der Geschichte sagt, wenn der zweite Weg gemalt hat; im Log steht `image-provider-refused`.

Live gemessen über den zweiten Weg mit fiktiven Kindern (`scripts/story-lab/pictures.ts --via openrouter --second-way`):

| Geschichte | gedruckt vorher | gedruckt jetzt | Aufrufe | Bilder | Regie und Prüfung |
|---|---|---|---|---|---|
| Das Buch mit Entenbacken (Folge) | 5 von 7 | 7 von 7 | 8 | 6,4 ¢ | 1,6 ¢ |
| Die Aufräummaschine hat Hunger (Serie) | 3 von 7 | 7 von 7 | 9 | 7,2 ¢ | 1,8 ¢ |

Mit einem gültigen Runware-Schlüssel ist die neue Druckregel nur nachgerechnet, noch nicht live gemessen.

## Schalter

- Wizard (für alle): erste Seite „Was möchtet ihr erleben?“, Karte „Eigene Geschichte“ → `storybookMode: true`, `storybookEngine: "talea-folge-v1"` (Admins können darunter eine Test-Pipeline wählen).
- `TALEA_EPISODE_FLEX=off` schickt den Schreiber in den Standardtarif (Standard ist Flex), `TALEA_EPISODE_MODE=two-step` statt One-Shot, `TALEA_EPISODE_WRITER_MODEL` ersetzt Sol als Schreiber, `TALEA_EPISODE_PLANNER_MODEL` den Planer im Zwei-Schritt-Modus.
- Testskript: `--mode one-shot|two-step`, `--writer`, `--planner`, `--hero-file`, `--learning`, `--dry`, `--via-openrouter` (OpenAI-Modelle über OpenRouter wie in Produktion), `--flex`.
- Kunden (seit 28.10.2026): „Eigene Geschichte“ läuft auf der Talea-Folge, „Figurenabenteuer“ auf der Figurenserie (`backend/story/customer-story-lane.ts`); alle anderen Lane-Felder werden entfernt. Anfragen ohne Lane (Tavi, ältere Apps) folgen `TALEA_CUSTOMER_STORY_ENGINE` (`talea-folge-v1`, sonst Standard-Pipeline).

## Offen

- Die Bilder mit Absatz-Pin und zwei Bildern je Kapitel (2026-10-26) sind per Test, aber nicht live geprüft. Auslöser war die Prod-Story „Der Riese hinterm Teig“ (35c175bb): Bildregie wählte richtige Absätze (22, 58), gespeichert wurde nur eine URL je Kapitel, das PDF druckte die Bilder an den Kapitelanfang, Magd Elsa (handelt in allen drei Kapiteln) stand in keinem der vier Bilder, das Titelbild war eine Kopie des letzten Kapitelbilds. Die App auf dem Handy zeigt weiter nur das erste Bild je Kapitel.
- Länge Alter 6–8: 600–800 Wörter je Kapitel (vorher 500–700; der Schreiber landete bei 505/503/579 auf dem Boden des Bereichs). Mittel also 1.800–2.400 Wörter statt 1.500–2.100.
- Kosten: „Der Riese hinterm Teig“ zahlte 5,9 ¢ statt 2,7 ¢ für den Text, weil der Flex-Aufruf nach 1,9 s abgelehnt wurde. Der Port versucht Flex jetzt nach 4 s noch einmal (nur bei 429/5xx ohne Abrechnung), erst dann Standard; jede abgelehnte Anfrage steht als Stufe `llm-attempt-failed` mit Grund im Story-Log.
- 3–5 Jahre ist schwächer (≈ 5,5–6): Die Methode ist für Kleine zu viel Maschinerie.
- Gegen Sols Tics hilft keine Regel vollständig (Sitzkissen, „Erst …, dann …“).

## Baupläne statt Ideenlotterie (Versuch, 2026-12-27, noch nicht in der Produktion)

Frage: Bringt ein vorab ausgearbeiteter Bauplan den Text näher an ein echtes Kinderbuch? Aufbau: Schreiber, Systemprompt, Lektorat und Reparatur wie in der Produktion; im One-Shot-Auftrag ersetzt ein von Hand geschriebener Bauplan (≈ 500 Wörter) den Teil „erfinde drei Ideen“ (`scripts/story-lab/run-story.ts --blueprints <dir>`). Fünf Szenarien (6–8 Jahre, mittel), blind bewertet.

| Runde | Opus-Note (Ø) | Sol-Note (Ø) | Duelle gegen heute |
|---|---|---|---|
| heute (r10–r13, 20 Geschichten; Sol: r13) | 6,0–6,1 | 7,4 | – |
| b2: erste Baupläne, viele Einfälle | 6,1 | 7,6 | 13:7 |
| b3: vereinfachte Baupläne (`blueprints-v2`) | 7,0 | 8,0 | 19:1 |
| b4: dieselben, zweiter Lauf | 6,8 | 7,6 | – |
| Originals (Eichung, 8 Folgen) | 6,5 | 7,4 | – |

- Der Gewinn kommt nicht vom Bauplan an sich, sondern vom **einfachen** Bauplan: eine Regel, ein Schauplatz, drei Steigerungen derselben Art, eine geschlossene Figurenliste („Mehr gibt es nicht“), wer und wo in den ersten drei Sätzen, und jede Wendung mit einem Grund, den ein Kind sofort versteht. Die überladenen Fassungen (b2) hatten mehr Witz und Herz als heute, verloren aber bei Klarheit und Logik.
- Kosten: Sol schreibt 3.300–3.700 statt 4.100 Output-Tokens je Geschichte, also kostenneutral bis leicht günstiger.
- Grenzen: nur fünf Ideen, alle von Claude und auf die Testfamilien zugeschnitten (Rollen von Nora und Ben usw.); rollenneutrale Baupläne, andere Altersstufen und das Figurenabenteuer sind nicht gemessen. Sol sieht die Logik weiterhin schwächer (1:9). Sprachfehler rutschen durch („der Hinterteil“).
- b1 lief versehentlich ohne Lektorat: `CLAUDE_BIN` zeigte auf eine gelöschte Programmversion, und Haiku fiel lautlos aus. Seitdem nimmt `bench-llm.ts` das laufende Programm (`CLAUDE_CODE_EXECPATH`). Bei Laborläufen auf `stage-…-failed.json` achten.
