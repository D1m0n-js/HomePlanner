# Rzut – projektowanie mieszkania w 3D

Aplikacja webowa (React, three.js przez react-three-fiber, TypeScript). Działa w całości w przeglądarce, bez serwera i bez konta.

```
npm install
npm run dev      # http://localhost:5173
npm test         # testy geometrii, kreatorów kuchni i przedpokoju, kosztorysu i zgodności plików
npm run build    # gotowa strona w dist/, do wrzucenia na dowolny hosting statyczny
npm run preview  # podgląd zbudowanej wersji
```

## Gdzie są dane

Projekty oraz własne meble i tekstury zapisują się same w IndexedDB tej przeglądarki. „Eksportuj” tworzy jeden plik `.rzut.json` z projektem i użytymi w nim własnymi modelami i teksturami; „Importuj” otwiera go na innym komputerze.

„Link” zapisuje cały projekt w adresie strony, po znaku `#`, więc jego treść nie trafia na serwer. Podkład, zdjęcie za oknem, własne tekstury i wczytane modele są domyślnie pomijane, żeby link był krótki.

## Zgodność plików

Format pliku ma nadal `version: 1`. Pola dodane po 1.0.0 są opcjonalne, a identyfikatorów mebli, tekstur i otworów nie wolno zmieniać ani usuwać. Pilnuje tego test, który wczytuje plik zapisany wersją 1.0.0 (`src/model/fixtures`).

## Meble IKEA

Bryły są uproszczone i rysowane w kodzie według wymiarów produktów. To nie są oryginalne modele IKEA (firma nie udostępnia publicznego API). Warianty (wymiary, fronty, kolory, układy korpusów) są opisane w `src/catalog/variants.ts`. Przed zakupem sprawdź wymiary na ikea.pl.
Dokładny model można dodać samemu: Meble → Moje → Dodaj własny mebel (GLB, glTF, OBJ, STL).

## Kod

- `src/model` – dane projektu, geometria ścian, zapis, kontrola kolizji, kosztorys, kreatory kuchni i przedpokoju
- `src/catalog` – katalog, generatory brył, tekstury
- `src/scene` – scena 3D, rzut 2D, obsługa myszy, dokładne obrazy (`render.ts`)
- `src/ui` – panele i okna dialogowe

Nowy mebel to jeden wpis w `src/catalog/items.ts`.
