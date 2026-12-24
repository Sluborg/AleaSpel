# Nästa steg: rum, vänner, prestationer

Förslag, inget är byggt. Ordningen är den jag rekommenderar.

## 1. Prestationer

- En sida med märken: "Vinn 100 medaljer", "Vinn 5 tävlingar", "Få 50 stjärnor i Barr", "Köp 30 saker", "Ha 5 djur".
- Varje märke har tre steg (brons, silver, guld) och ger medaljer eller en sak som bara finns där.
- Det hon redan har gjort räknas så långt det går att se i sparfilen. Köp och vinster från förr finns inte räknade överallt.
- Kräver ett tillägg i sparfilen (ny version). Behöver inget moln.

## 2. Eget rum

- Steg A: välj tapet, färg på väggen, golv och fönster (form och storlek). Byts med en knapp i rummet, gäller varje rum för sig.
- Steg B: fler rum åt sidan. Hon trycker på "Nytt rum", väljer sort (sovrum, badrum, kök, lekrum) och får ett startpaket med saker till just det rummet.
- En vägg med dörröppning skiljer rummen åt, och ytterdörren sitter i det första.
- Kräver nya målade bilder av Astra: fönster, dörr, väggar utan fönster, badrum och kök.
- Kräver ett tillägg i sparfilen, samma som för märkena.

## 3. Vänner

Spelet ligger i dag på en sida utan server, och allt sparas bara i telefonen. Två vägar:

- Vänkort: spelet gör en länk med hennes lag, hus och djur. Vännen öppnar den och kan titta runt.
  Ingen server, inget konto. Men det är en ögonblicksbild, hon måste skicka en ny när något ändrats.
- Vänkod med moln: varje spelare får en kod, till exempel KANIN-4821. Vännen skriver in den och ser alltid det senaste.
  Samma moln kan också spara spelet, så att det går att flytta till en ny telefon.
  Kräver ett konto hos en molntjänst som en vuxen äger.

Regler jag vill hålla för barn, oavsett väg: ingen chatt, inga riktiga namn eller bilder, bara titta och inte ändra,
och en vuxen godkänner varje ny vän.

**Stefan 24 december: no snapshots (vänkort is out), cloud save is needed, and friends can leave each other ready-made emojis.**

Plan, waits for his choice of cloud (I recommend Cloudflare Workers + D1, then Firebase, then Supabase):
- The phone saves as today and sends a copy. The game works without a connection. The server keeps the last ten copies.
- A secret code that a parent keeps brings everything back on a new phone. It is not the friend code.
- Friend code (KANIN-4821), the friend answers yes or no (no parent step, Stefan 24 December), look but not change, about ten fixed emojis, no text.
- Names of gymnasts and pets are free text and friends see them.
- Stefan makes the account and puts the key in GitHub's secrets, never in the chat.

- Moderation (Stefan 24 December): he does not want to look himself. Lead checks new names once a day, renames or shuts off what is bad, and writes to him only when something was wrong. A word filter takes the rest at once.
- Admin page with each player's names and secret code, so that Stefan can give a child the code again.
- Stored: the save and the codes. Never e-mail or surname. A player who has been away for a year is deleted.

## Tävlingar som egen del (Stefan, 24 december: harder competitions and a ranking, so they get better at the games)

Proposal, waits for his yes:
- A sixth place in the menu, Tävlingar. Gymmet keeps Träna. Stjärnhopp becomes an event of its own among the others.
- Five divisions: Brons, Silver, Guld, Diamant, Stjärna. Harder patterns, less time and better rival teams in each.
- Ranking table with the rival teams. Points for every competition, the top moves up. Nobody moves down.
- Each division has fixed difficulty, so a better result means that she is better. Today the level follows her and evens it out.
- Needs a new field in the save (division and points).

## Menu and grouping (review 24 December, twelve walks as a child would tap)

Lead does 1, 3 and 5 now, they move nothing. 2, 4, 6, 7 and 8 wait for Stefan.

1. A present has "Gå dit" or "Ta på", as in Butik. New things are marked NY! and come first.
2. Tävling is a place of its own in the menu (bottom row: Lag, Tävling, Butik): Tävlingsdag, all apparatus with records, the cups, divisions.
3. A tap on the girl on the meadow opens Lag.
4. Choose who trains or competes on the apparatus card.
5. The cups open from Pokalhylla too, and from Tävlingsdag when she has won one.
6. Garderob: Tröjor, Byxor och kjolar, Klänningar, Dräkter, Jackor, Skor, Strumpor, Väskor, Hattar och rosetter, Pynt (with glasses).
7. "Ansikte" becomes "Hår och ansikte", Hår first. Smink: Rouge, Ögonskugga, Läppar, Ansiktsmålning.
8. Butik has the same words as Garderob, and Möbler gets a few kinds.
